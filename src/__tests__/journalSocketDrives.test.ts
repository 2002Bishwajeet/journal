// @vitest-environment happy-dom
/**
 * #1599: the app's hooks share one js-lib socket, and js-lib keeps the drives of its first
 * subscriber, refusing a later one with other drives. So every subscriber must pass the same
 * drives, decided once the security context has loaded, or the connector drive's events never
 * arrive and an agent's edit waits for the next sync.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement as h, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { AppPermissionType } from '@homebase-id/js-lib/network';
import { ApiType, type DotYouClient, type TargetDrive, type TypedConnectionNotification } from '@homebase-id/js-lib/core';
import { JOURNAL_CONNECTOR_DRIVE, JOURNAL_DRIVE, JOURNAL_FILE_TYPE } from '@/lib/homebase/config';
import type { SyncService } from '@/lib/homebase/SyncService';

type Handler = (client: DotYouClient, notification: TypedConnectionNotification) => void;

const m = vi.hoisted(() => {
    const same = (a: TargetDrive, b: TargetDrive) => a.alias === b.alias && a.type === b.type;
    const handlers: Handler[] = [];
    // As js-lib's WebsocketProvider: set by the first connect and kept for the page's life
    let drives: TargetDrive[] | undefined;
    return {
        context: undefined as unknown,
        reset: () => {
            handlers.length = 0;
            drives = undefined;
        },
        // js-lib's Subscribe: the handler is added before the drive check, which throws
        Subscribe: async (_client: DotYouClient, wanted: TargetDrive[], handler: Handler) => {
            if (handlers.includes(handler)) return;
            handlers.push(handler);
            if (drives && (drives.length !== wanted.length || wanted.some((d) => !drives!.some((s) => same(s, d)))))
                throw new Error('Socket already connected with different drives');
            drives ??= wanted;
        },
        Unsubscribe: (handler: Handler) => {
            const i = handlers.indexOf(handler);
            if (i !== -1) handlers.splice(i, 1);
        },
        /** The server sends only the events of the drives the socket was opened with. */
        deliver: (notification: TypedConnectionNotification & { targetDrive: TargetDrive }) => {
            if (drives?.some((d) => same(d, notification.targetDrive))) handlers.forEach((handler) => handler(client, notification));
        },
    };
});

const client = {
    getHostIdentity: () => 'alice.example',
    getType: () => ApiType.App,
    getSharedSecret: () => new Uint8Array([1]),
} as unknown as DotYouClient;

vi.mock('@homebase-id/js-lib/core', async (orig) => ({ ...(await orig<object>()), Subscribe: m.Subscribe, Unsubscribe: m.Unsubscribe, Notify: vi.fn() }));
vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => client }));
vi.mock('@/hooks/securityContext/useSecurityContext', () => ({ useSecurityContext: () => ({ fetch: { data: m.context } }) }));
vi.mock('@/lib/homebase/zk', () => ({ isZkEnabled: () => false }));
// The push pass ran today: it makes no request
vi.mock('@/lib/db/queries/appState', () => ({ getAppState: async () => Date.now(), saveAppState: vi.fn() }));

import { useJournalWebsocket } from '@/hooks/useJournalWebsocket';
import { usePeerPushSubscriptions } from '@/hooks/usePeerPushSubscriptions';
import { onConnectorPassRequest } from '@/lib/agent/connectorMirror';

const contextWith = (drives: TargetDrive[]) => ({
    caller: { securityLevel: 'owner' },
    permissionContext: {
        permissionGroups: [{
            permissionSet: { keys: [AppPermissionType.SendPushNotifications] },
            driveGrants: drives.map((drive) => ({ permissionedDrive: { drive, permission: [1, 2] } })),
        }],
    },
});

const syncService = {} as SyncService;
function Hooks() {
    // As the layout: the push hook may reach the socket first
    usePeerPushSubscriptions();
    useJournalWebsocket({ isEnabled: true, syncService, onReconnect: async () => {} });
    return null;
}

let root: Root;
const queryClient = new QueryClient();
const render = () => act(async () => root.render(h(QueryClientProvider, { client: queryClient }, h(Hooks))));
const agentWrite = () =>
    act(async () => {
        m.deliver({
            notificationType: 'fileModified',
            targetDrive: JOURNAL_CONNECTOR_DRIVE,
            header: { fileMetadata: { versionTag: 'v2', updated: 2, appData: { uniqueId: 'note-1', fileType: JOURNAL_FILE_TYPE } } },
        } as unknown as TypedConnectionNotification & { targetDrive: TargetDrive });
        // The queue flushes after 700ms without a notification
        await vi.advanceTimersByTimeAsync(1000);
    });

let passes = vi.fn<() => void>();
let stopListening: () => void;
let errors: ReturnType<typeof vi.spyOn>;
beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    m.reset();
    m.context = undefined;
    passes = vi.fn<() => void>();
    stopListening = onConnectorPassRequest(passes);
    errors = vi.spyOn(console, 'error');
    root = createRoot(document.createElement('div'));
});

afterEach(async () => {
    await act(async () => root.unmount());
    stopListening();
    errors.mockRestore();
    vi.useRealTimers();
});

describe("the app's shared socket", () => {
    it('gets the connector drive when its grant loads after the first render, with the push hook subscribed too', async () => {
        await render();
        m.context = contextWith([JOURNAL_DRIVE, JOURNAL_CONNECTOR_DRIVE]);
        await render();

        await agentWrite();

        expect(passes).toHaveBeenCalledTimes(1);
        expect(errors).not.toHaveBeenCalledWith('[WebsocketSubscriber] Subscribe failed:', expect.anything());
    });

    it('gets the connector drive when the security context is there from the start', async () => {
        m.context = contextWith([JOURNAL_DRIVE, JOURNAL_CONNECTOR_DRIVE]);
        await render();

        await agentWrite();

        expect(passes).toHaveBeenCalledTimes(1);
        expect(errors).not.toHaveBeenCalledWith('[WebsocketSubscriber] Subscribe failed:', expect.anything());
    });
});

// @vitest-environment happy-dom
/**
 * An app token's security context says caller 'owner', so useHasWriteAccess is true for every
 * drive. The connector drive (#1543) is only granted once the owner allows it, so nothing may
 * touch it before then: no pass, no queries, no websocket subscription (HTTP 400 "Invalid drive id").
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement as h, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { JOURNAL_CONNECTOR_DRIVE, JOURNAL_DRIVE } from '@/lib/homebase/config';
import { EMPTY_GRANTS } from '@/lib/agent/grants';

const mocks = vi.hoisted(() => ({
    context: undefined as unknown,
    runConnectorPass: vi.fn(),
    listRequests: vi.fn(),
    loadReadLog: vi.fn(),
    useAgentGrants: vi.fn(),
    subscribedDrives: undefined as unknown,
}));

vi.mock('@/hooks/securityContext/useSecurityContext', () => ({ useSecurityContext: () => ({ fetch: { data: mocks.context } }) }));
vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => ({ getHostIdentity: () => 'alice.example' }) }));
vi.mock('@/hooks/useAgentGrants', () => ({ useAgentGrants: mocks.useAgentGrants }));
vi.mock('@/hooks/useSyncService', () => ({ useSyncService: () => ({ lastSyncedAt: 1, sync: vi.fn(), syncNote: vi.fn(), syncFolder: vi.fn() }) }));
vi.mock('@/hooks/useNoteCollaboration', () => ({ useNoteCollaboration: () => ({ share: vi.fn(), revoke: vi.fn() }) }));
vi.mock('@/hooks/useMoveNote', () => ({ useMoveNote: () => vi.fn() }));
vi.mock('@/hooks/useNotes', () => ({ useNotes: () => ({ trashNote: { mutateAsync: vi.fn() } }) }));
vi.mock('@/hooks/useFolders', () => ({ findOrCreateFolderByName: vi.fn() }));
vi.mock('@/lib/db', () => ({ getNotesByIds: async () => [] }));
vi.mock('@/lib/agent/connectorMirror', async (orig) => ({
    ...(await orig<object>()),
    createConnectorStore: () => ({}),
    runConnectorPass: mocks.runConnectorPass,
}));
vi.mock('@/lib/homebase/ConnectorDriveProvider', () => ({
    ConnectorDriveProvider: class {
        listRequests = mocks.listRequests;
        loadReadLog = mocks.loadReadLog;
    },
}));
vi.mock('@/hooks/useWebsocketSubscriber', () => ({
    useWebsocketSubscriber: (...args: unknown[]) => {
        mocks.subscribedDrives = args[3];
        return false;
    },
}));
vi.mock('@/lib/homebase/zk', () => ({ isZkEnabled: () => false }));

import { useAgentConnector, useAgentAccessRequests, useAgentReadLog } from '@/hooks/useAgentConnector';
import { useJournalWebsocket } from '@/hooks/useJournalWebsocket';

const ownerContext = (drives: unknown[]) => ({
    caller: { securityLevel: 'owner' },
    permissionContext: { permissionGroups: [{ driveGrants: drives.map((drive) => ({ permissionedDrive: { drive, permission: [1, 2] } })) }] },
});

function Hooks() {
    useAgentConnector();
    useAgentAccessRequests([]);
    useAgentReadLog();
    useJournalWebsocket({ isEnabled: true, syncService: null, onReconnect: async () => {} });
    return null;
}

let root: Root;
async function render() {
    root = createRoot(document.createElement('div'));
    await act(async () => root.render(h(QueryClientProvider, { client: new QueryClient() }, h(Hooks))));
    // The pass starts 1s after it is ready
    await act(async () => vi.advanceTimersByTimeAsync(1500));
}

beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.useFakeTimers();
    vi.clearAllMocks();
    mocks.useAgentGrants.mockImplementation(({ enabled } = { enabled: true }) => ({ grants: EMPTY_GRANTS, isLoaded: enabled, renewRead: vi.fn(), setFolder: vi.fn() }));
    mocks.runConnectorPass.mockResolvedValue({ accessRequests: [], changed: false });
    mocks.listRequests.mockResolvedValue({ requests: [] });
    mocks.loadReadLog.mockResolvedValue({ version: 1, reads: [] });
});

afterEach(async () => {
    await act(async () => root.unmount());
    vi.useRealTimers();
});

describe('connector drive gate', () => {
    it('an owner-level app token without the connector grant touches nothing on that drive', async () => {
        mocks.context = ownerContext([JOURNAL_DRIVE]);
        await render();

        expect(mocks.useAgentGrants).toHaveBeenCalledWith({ enabled: false });
        expect(mocks.runConnectorPass).not.toHaveBeenCalled();
        expect(mocks.listRequests).not.toHaveBeenCalled();
        expect(mocks.loadReadLog).not.toHaveBeenCalled();
        expect(mocks.subscribedDrives).toEqual([JOURNAL_DRIVE]);
    });

    it('with the connector grant, the pass, queries and websocket subscription run', async () => {
        mocks.context = ownerContext([JOURNAL_DRIVE, JOURNAL_CONNECTOR_DRIVE]);
        await render();

        expect(mocks.useAgentGrants).toHaveBeenCalledWith({ enabled: true });
        expect(mocks.runConnectorPass).toHaveBeenCalled();
        expect(mocks.listRequests).toHaveBeenCalledWith('access');
        expect(mocks.loadReadLog).toHaveBeenCalled();
        expect(mocks.subscribedDrives).toEqual([JOURNAL_DRIVE, JOURNAL_CONNECTOR_DRIVE]);
    });
});

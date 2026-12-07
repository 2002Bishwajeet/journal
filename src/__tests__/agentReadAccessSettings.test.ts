// @vitest-environment happy-dom
/** #1559: Settings → Agent access shows the read term, turns it off or revokes, and lists the read log. */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createElement as h, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { READ_TERM_MS, type AgentGrants } from '@/lib/agent/grants';
import { JOURNAL_MCP_APP_ID } from '../../mcp/config';

const mocks = vi.hoisted(() => ({
    load: vi.fn(),
    save: vi.fn(),
    loadReadLog: vi.fn(),
    getNotesByIds: vi.fn(),
}));

vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => ({ getRoot: () => 'https://frodo.dotyou.cloud' }) }));
vi.mock('@/lib/homebase/AgentGrantsDriveProvider', () => ({
    AgentGrantsDriveProvider: class {
        load = mocks.load;
        save = mocks.save;
    },
}));
vi.mock('@/lib/homebase/ConnectorDriveProvider', () => ({
    ConnectorDriveProvider: class {
        loadReadLog = mocks.loadReadLog;
    },
}));
vi.mock('@/lib/db', () => ({ getNotesByIds: mocks.getNotesByIds }));
vi.mock('@/hooks/securityContext/useHasConnectorDrive', () => ({ useHasConnectorDrive: () => true }));
vi.mock('@/hooks/useFolders', () => ({ useFolders: () => ({ get: { data: [] } }) }));
vi.mock('@/hooks/useNotes', () => ({ useNotesByFolder: () => ({ data: [] }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/hooks/auth/useMissingPermissions', () => ({ useMissingPermissions: () => undefined }));
vi.mock('@/hooks/useAgentConnector', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/hooks/useAgentConnector')>()),
    useAgentAccessRequests: () => ({ requests: [], approve: vi.fn(), decline: vi.fn() }),
}));

import AgentAccessSection from '@/components/settings/sections/AgentAccessSection';

const granted: AgentGrants = { version: 1, folders: { F1: 'read' }, notes: {} };
let root: Root;

async function render(grants: AgentGrants) {
    mocks.load.mockResolvedValue({ grants, versionTag: 'v1', fileId: 'file-1' });
    const el = document.createElement('div');
    document.body.appendChild(el);
    root = createRoot(el);
    await act(async () => root.render(h(QueryClientProvider, { client: new QueryClient() }, h(AgentAccessSection))));
    await vi.waitFor(async () => {
        await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
        expect(document.body.textContent).toContain('Notes agents read');
    });
}

const button = (name: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === name);
const text = () => document.body.textContent ?? '';

beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = '';
    vi.clearAllMocks();
    mocks.save.mockResolvedValue({ versionTag: 'v2', fileId: 'file-1' });
    mocks.loadReadLog.mockResolvedValue({ version: 1, reads: [] });
    mocks.getNotesByIds.mockResolvedValue([]);
});

afterEach(async () => act(async () => root.unmount()));

describe('Agent access read term (#1559)', () => {
    it('shows when read access ends, and turning it off saves it off', async () => {
        const readUntil = Date.now() + READ_TERM_MS;
        await render({ ...granted, readUntil });

        expect(text()).toContain(`Read access ends ${new Date(readUntil).toLocaleDateString()}`);
        await act(async () => button('Turn off')?.click());

        expect(mocks.save).toHaveBeenCalledWith({ ...granted, readUntil: 0 }, 'v1', 'file-1');
    });

    it('shows read access off, with Turn on in place of Turn off', async () => {
        await render({ ...granted, readUntil: 0 });

        expect(text()).toContain('Read access is off');
        expect(button('Turn off')).toBeUndefined();
        expect(button('Turn on')).toBeDefined();
    });

    it('revokes every grant and links to the MCP app on the owner console', async () => {
        await render(granted);

        const link = [...document.querySelectorAll('a')].find((a) => a.textContent?.includes('Owner console'));
        expect(link?.getAttribute('href')).toBe(`https://frodo.dotyou.cloud/owner/apps/${JOURNAL_MCP_APP_ID}`);
        await act(async () => button('Revoke')?.click());

        expect(mocks.save).toHaveBeenCalledWith({ version: 1, folders: {}, notes: {}, readUntil: 0 }, 'v1', 'file-1');
    });
});

describe('Agent access read log (#1559)', () => {
    it('lists reads newest first, by title, or as a note not on this device', async () => {
        mocks.loadReadLog.mockResolvedValue({ version: 1, reads: [{ noteId: 'here', at: 1 }, { noteId: 'gone', at: 2 }] });
        mocks.getNotesByIds.mockResolvedValue([{ docId: 'here', title: 'Trip notes' }]);
        await render(granted);

        await vi.waitFor(() => expect(text()).toContain('Trip notes'));
        const body = text();
        expect(body).toContain('A note not on this device');
        expect(body.indexOf('A note not on this device')).toBeLessThan(body.indexOf('Trip notes'));
    });

    it('says so when nothing has been read', async () => {
        await render(granted);
        await vi.waitFor(() => expect(text()).toContain('No reads yet.'));
    });
});

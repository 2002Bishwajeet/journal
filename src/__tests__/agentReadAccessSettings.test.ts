// @vitest-environment happy-dom
/** Settings → Agent access: the page's order and texts (#1729), the read term, revoking and the read log (#1559). */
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
    requests: [] as unknown[],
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
vi.mock('@/hooks/useFolders', () => ({ useFolders: () => ({ get: { data: [{ id: 'F1', name: 'Work' }, { id: 'F2', name: 'Diary', locked: true }] } }) }));
vi.mock('@/hooks/useNotes', () => ({ useNotesByFolder: () => ({ data: [] }) }));
vi.mock('sonner', () => ({ toast: { error: vi.fn() } }));
vi.mock('@/hooks/auth/useMissingPermissions', () => ({ useMissingPermissions: () => ({ url: 'https://frodo.dotyou.cloud/owner/appupdate' }) }));
vi.mock('@/hooks/useAgentConnector', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/hooks/useAgentConnector')>()),
    useAgentAccessRequests: () => ({ requests: mocks.requests, approve: vi.fn(), decline: vi.fn() }),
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
const readSwitch = () => document.getElementById('agent-read-access');
const date = (ms: number) => new Date(ms).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    document.body.innerHTML = '';
    vi.clearAllMocks();
    localStorage.clear();
    mocks.requests = [];
    mocks.save.mockResolvedValue({ versionTag: 'v2', fileId: 'file-1' });
    mocks.loadReadLog.mockResolvedValue({ version: 1, reads: [] });
    mocks.getNotesByIds.mockResolvedValue([]);
});

afterEach(async () => act(async () => root.unmount()));

describe('Agent access page (#1729)', () => {
    it('opens with a short intro and keeps every fact as a note under its group', async () => {
        await render(granted);

        const intro = document.querySelector('p')!;
        expect(intro.textContent).toBe('Agents like Claude Code and Codex see no private note until you grant it here.');
        expect(intro.nextElementSibling?.textContent).toBe('Set up the MCP server');

        const group = (title: string) => [...document.querySelectorAll('h3')].find((el) => el.textContent === title)!.parentElement!.parentElement!.textContent;
        expect(group('Folders')).toContain('Homebase lets agents reach only that, your public notes and your feed.');
        expect(group('Sharing')).toContain('They can publish to your feed, so they can also change or delete the posts there.');
    });

    it('orders the groups: requests, notices, read access, folders, sharing, reads, removal', async () => {
        mocks.requests = [{ fileId: 'r1', request: { v: 1, kind: 'access', folder: 'Trips', access: 'read', reason: 'Plan', at: 1 }, folder: undefined }];
        await render(granted);

        const positions = ['Requests', 'Agent notes drive', 'Agent access changed', 'Let agents read', 'Folders', 'Sharing', 'Notes agents read', 'Remove access'].map(
            (title) => text().indexOf(title),
        );
        expect(positions).not.toContain(-1);
        expect(positions).toEqual([...positions].sort((a, b) => a - b));
        expect([...document.querySelectorAll('button')].at(-1)?.textContent).toBe('Revoke agent access');
    });

    it("opens a folder's notes from its name, and never a locked folder's", async () => {
        await render(granted);

        expect(button('Notes')).toBeUndefined();
        expect(button('Diary')).toBeUndefined();
        expect(button('Work')?.getAttribute('aria-expanded')).toBe('false');
        await act(async () => button('Work')?.click());

        expect(button('Work')?.getAttribute('aria-expanded')).toBe('true');
        expect(text()).toContain('No notes in this folder.');
    });
});

describe('Agent access read term (#1559)', () => {
    it('shows when read access ends, and switching it off saves it off', async () => {
        const readUntil = Date.now() + READ_TERM_MS;
        await render({ ...granted, readUntil });

        expect(text()).toContain(`Ends ${date(readUntil)}`);
        expect(readSwitch()?.getAttribute('aria-checked')).toBe('true');
        await act(async () => readSwitch()?.click());

        expect(mocks.save).toHaveBeenCalledWith({ ...granted, readUntil: 0 }, 'v1', 'file-1');
    });

    it('starts 30 days when it is switched on, with no renew row while it is off', async () => {
        await render({ ...granted, readUntil: 0 });

        expect(readSwitch()?.getAttribute('aria-checked')).toBe('false');
        expect(button('Renew for 30 days')).toBeUndefined();
        const before = Date.now();
        await act(async () => readSwitch()?.click());

        expect(mocks.save.mock.calls[0][0].readUntil).toBeGreaterThanOrEqual(before + READ_TERM_MS);
        expect(readSwitch()?.getAttribute('aria-checked')).toBe('true');
    });

    it('renews for 30 days from now', async () => {
        await render({ ...granted, readUntil: Date.now() + 1000 * 60 * 60 });
        const before = Date.now();
        await act(async () => button('Renew for 30 days')?.click());

        const { readUntil } = mocks.save.mock.calls[0][0];
        expect(readUntil).toBeGreaterThanOrEqual(before + READ_TERM_MS);
        await vi.waitFor(() => expect(text()).toContain(`Ends ${date(readUntil)}`));
    });

    it('asks before revoking, then removes every grant', async () => {
        await render(granted);

        await act(async () => button('Revoke agent access')?.click());
        const dialog = document.querySelector('[role=dialog]');
        expect(dialog?.textContent).toContain('removes the access you gave to every folder and note');
        expect(mocks.save).not.toHaveBeenCalled();
        await act(async () => button('Cancel')?.click());
        expect(mocks.save).not.toHaveBeenCalled();

        await act(async () => button('Revoke agent access')?.click());
        await act(async () => button('Revoke')?.click());
        expect(mocks.save).toHaveBeenCalledWith({ version: 1, folders: {}, notes: {}, readUntil: 0 }, 'v1', 'file-1');
    });

    it('links to the MCP app on the owner console', async () => {
        await render(granted);
        const link = [...document.querySelectorAll('a')].find((a) => a.textContent === 'Open the owner console');
        expect(link?.getAttribute('href')).toBe(`https://frodo.dotyou.cloud/owner/apps/${JOURNAL_MCP_APP_ID}`);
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

    it('shows the newest three reads, and all of them on request', async () => {
        mocks.loadReadLog.mockResolvedValue({ version: 1, reads: [1, 2, 3, 4, 5].map((at) => ({ noteId: `n${at}`, at })) });
        mocks.getNotesByIds.mockResolvedValue([1, 2, 3, 4, 5].map((at) => ({ docId: `n${at}`, title: `Read ${at}` })));
        await render(granted);

        await vi.waitFor(() => expect(text()).toContain('Read 3'));
        expect(text()).not.toContain('Read 2');
        await act(async () => button('Show all 5')?.click());
        expect(text()).toContain('Read 1');
        await act(async () => button('Show fewer')?.click());
        expect(text()).not.toContain('Read 2');
    });

    it('says so when nothing has been read', async () => {
        await render(granted);
        await vi.waitFor(() => expect(text()).toContain('No reads yet.'));
    });
});

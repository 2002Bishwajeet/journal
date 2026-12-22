// @vitest-environment happy-dom
/**
 * Session state (last note/folder) is device-local UI state
 * kept in localStorage. The app_state row is only read for sessions saved before
 * that move — and that read waits on the whole database boot, so it must never
 * overwrite where the user has navigated to in the meantime.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createElement as h, act } from 'react';
import { createRoot } from 'react-dom/client';

const mocks = vi.hoisted(() => ({
    getAppState: vi.fn<(key: string) => Promise<unknown>>(async () => null),
    getSearchIndexEntry: vi.fn<(docId: string) => Promise<unknown>>(async () => null),
    navigate: vi.fn(),
    sessionRestoreDone: vi.fn(),
    location: { pathname: '/', search: '' } as { pathname: string; search: string },
}));
vi.mock('@/lib/db', () => ({
    getAppState: mocks.getAppState,
    getSearchIndexEntry: mocks.getSearchIndexEntry,
}));
vi.mock('@/lib/resumeRestore', () => ({ sessionRestoreDone: mocks.sessionRestoreDone }));
vi.mock('react-router-dom', () => ({
    useLocation: () => mocks.location,
    useNavigate: () => mocks.navigate,
}));

import { useSessionPersistence } from '@/hooks/useSessionPersistence';
import { SESSION_STORAGE_KEY } from '@/lib/storage';

beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    vi.clearAllMocks();
    mocks.getAppState.mockResolvedValue(null);
    mocks.getSearchIndexEntry.mockResolvedValue(null);
    mocks.location = { pathname: '/', search: '' };
});

function Probe() {
    useSessionPersistence();
    return null;
}

async function mountSession() {
    const el = document.createElement('div');
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => { root.render(h(Probe)); });
    return {
        // The save is debounced by 500ms.
        settle: (ms = 700) => act(async () => { await new Promise((r) => setTimeout(r, ms)); }),
        unmount: async () => { await act(async () => root.unmount()); el.remove(); },
    };
}

const storedSession = () => JSON.parse(localStorage.getItem(SESSION_STORAGE_KEY) ?? 'null');

describe('useSessionPersistence', () => {
    it('does not overwrite the current note when the legacy read resolves late', async () => {
        let resolveLegacy: (value: unknown) => void = () => { };
        mocks.getAppState.mockImplementation(
            () => new Promise((resolve) => { resolveLegacy = resolve; }),
        );
        mocks.location = { pathname: '/folder-1/note-1', search: '' };

        const s = await mountSession();

        // The database finally answers, long after the user opened note-1.
        resolveLegacy({
            lastFolderId: 'old-folder',
            lastNoteId: 'old-note',
            scrollPositions: {},
            sidebarCollapsed: false,
        });
        await s.settle();

        expect(mocks.getAppState).toHaveBeenCalledWith('session_state'); // the race really happened
        expect(storedSession()).toMatchObject({
            lastFolderId: 'folder-1',
            lastNoteId: 'note-1',
        });

        await s.unmount();
    });

    it('adopts and persists the legacy session when nothing has been navigated to', async () => {
        mocks.getAppState.mockResolvedValue({
            lastFolderId: 'folder-9',
            lastNoteId: 'note-9',
            scrollPositions: { 'note-9': 42 },
            sidebarCollapsed: true,
        });

        const s = await mountSession();
        await s.settle(300);

        expect(storedSession()).toMatchObject({
            lastFolderId: 'folder-9',
            lastNoteId: 'note-9',
            scrollPositions: { 'note-9': 42 },
            sidebarCollapsed: true,
        });

        await s.unmount();
    });

    it('reads localStorage instead of the database once a session is stored', async () => {
        localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({
            lastFolderId: 'folder-2',
            lastNoteId: 'note-2',
            scrollPositions: {},
            sidebarCollapsed: false,
        }));
        mocks.location = { pathname: '/folder-2/note-2', search: '' };

        const s = await mountSession();
        await s.settle();

        expect(mocks.getAppState).not.toHaveBeenCalled();

        await s.unmount();
    });

    describe('restoring the last note on a cold start', () => {
        beforeEach(() => {
            localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify({
                lastFolderId: 'f1',
                lastNoteId: 'n1',
                scrollPositions: {},
                sidebarCollapsed: false,
            }));
        });

        it('lands on the folder when the last note no longer exists', async () => {
            mocks.getSearchIndexEntry.mockResolvedValue(null);

            const s = await mountSession();
            await s.settle(200);

            expect(mocks.getSearchIndexEntry).toHaveBeenCalledWith('n1');
            expect(mocks.navigate).toHaveBeenCalledWith('/f1', { replace: true });
            expect(mocks.navigate).not.toHaveBeenCalledWith('/f1/n1', expect.anything());

            await s.unmount();
        });

        it('lands on the folder when the last note was archived', async () => {
            mocks.getSearchIndexEntry.mockResolvedValue({ docId: 'n1', metadata: { archivalStatus: 1 } });

            const s = await mountSession();
            await s.settle(200);

            expect(mocks.navigate).toHaveBeenCalledWith('/f1', { replace: true });
            expect(mocks.navigate).not.toHaveBeenCalledWith('/f1/n1', expect.anything());

            await s.unmount();
        });

        it('reopens the last note when it is still active', async () => {
            mocks.getSearchIndexEntry.mockResolvedValue({ docId: 'n1', metadata: { archivalStatus: 0 } });

            const s = await mountSession();
            await s.settle(200);

            expect(mocks.navigate).toHaveBeenCalledWith('/f1/n1', { replace: true });

            await s.unmount();
        });

        it('says the restore is done once it has moved, not while the database is still opening (#1654)', async () => {
            let resolveEntry: (value: unknown) => void = () => { };
            mocks.getSearchIndexEntry.mockImplementation(
                () => new Promise((resolve) => { resolveEntry = resolve; }),
            );
            const s = await mountSession();
            await s.settle(200);
            expect(mocks.getSearchIndexEntry).toHaveBeenCalledWith('n1');
            expect(mocks.sessionRestoreDone).not.toHaveBeenCalled();

            resolveEntry({ docId: 'n1', metadata: { archivalStatus: 0 } });
            await s.settle(50);
            expect(mocks.navigate).toHaveBeenCalledWith('/f1/n1', { replace: true });
            expect(mocks.sessionRestoreDone).toHaveBeenCalledOnce();

            await s.unmount();
        });

        it('says the restore is done when there is nothing to go back to, and when it fails (#1654)', async () => {
            localStorage.clear();
            const nothing = await mountSession();
            await nothing.settle(200);
            expect(mocks.navigate).not.toHaveBeenCalled();
            expect(mocks.sessionRestoreDone).toHaveBeenCalledOnce();
            await nothing.unmount();

            const error = vi.spyOn(console, 'error').mockImplementation(() => { });
            mocks.getAppState.mockRejectedValue(new Error('the database is gone'));
            const failed = await mountSession();
            await failed.settle(200);
            expect(mocks.sessionRestoreDone).toHaveBeenCalledTimes(2);
            await failed.unmount();
            error.mockRestore();
        });

        it('does not pull the user back when they navigate while the restore is pending, and stops waiting (#1670)', async () => {
            let resolveEntry: (value: unknown) => void = () => { };
            mocks.getSearchIndexEntry.mockImplementation(
                () => new Promise((resolve) => { resolveEntry = resolve; }),
            );
            const el = document.createElement('div');
            document.body.appendChild(el);
            const root = createRoot(el);
            await act(async () => { root.render(h(Probe)); });
            await act(async () => { await new Promise((r) => setTimeout(r, 200)); });
            expect(mocks.getSearchIndexEntry).toHaveBeenCalledWith('n1'); // the restore is in flight

            // The user taps another folder while the index read is slow.
            mocks.location = { pathname: '/f2', search: '' };
            await act(async () => { root.render(h(Probe)); });
            resolveEntry({ docId: 'n1', metadata: { archivalStatus: 0 } });
            await act(async () => { await new Promise((r) => setTimeout(r, 50)); });

            expect(mocks.navigate).not.toHaveBeenCalled();
            expect(mocks.sessionRestoreDone).toHaveBeenCalled();

            await act(async () => root.unmount());
            el.remove();
        });

        it.each([
            ['the URL has a query string', () => { mocks.location = { pathname: '/', search: '?action=search' }; }],
            ['the URL is not the root', () => { mocks.location = { pathname: '/f2', search: '' }; }],
            ['the page was reloaded', () => {
                vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' }] as unknown as PerformanceEntryList);
            }],
        ])('says the restore is done when there is none because %s (#1670)', async (_, arrange) => {
            arrange();

            const s = await mountSession();
            await s.settle(200);

            expect(mocks.navigate).not.toHaveBeenCalled();
            expect(mocks.sessionRestoreDone).toHaveBeenCalledOnce();

            await s.unmount();
            vi.restoreAllMocks();
        });

        it.each(['?action=new', '?tag=x'])('does not restore when the URL has a query string (%s)', async (search) => {
            mocks.getSearchIndexEntry.mockResolvedValue({ docId: 'n1', metadata: { archivalStatus: 0 } });
            mocks.location = { pathname: '/', search };

            const s = await mountSession();
            await s.settle(200);

            expect(mocks.navigate).not.toHaveBeenCalled();

            await s.unmount();
        });

        it.each(['reload', 'back_forward'])('does not restore when the page loaded by %s', async (type) => {
            mocks.getSearchIndexEntry.mockResolvedValue({ docId: 'n1', metadata: { archivalStatus: 0 } });
            const entries = vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type } as PerformanceNavigationTiming]);

            const s = await mountSession();
            await s.settle(200);

            expect(mocks.navigate).not.toHaveBeenCalled();

            await s.unmount();
            entries.mockRestore();
        });
    });
});

// @vitest-environment happy-dom
/** #1093: ?action=today opens today's note once; ?action=search&q= opens the search with the query. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { act, createElement, useState } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { BrowserRouter, MemoryRouter, useNavigate } from 'react-router-dom';
import { useLayoutUrlActions } from '@/hooks/useLayoutUrlActions';
import { useOverlayHistory } from '@/hooks/useOverlayHistory';
import { setCanEdit, useCanEditAnswer } from '@/hooks/useCanEdit';
import { takeNewNote } from '@/lib/newNoteFocus';

let root: Root;

async function mount(url: string, openSearch = vi.fn(), openToday = vi.fn(async () => {})) {
    const createNote = vi.fn(async () => ({ docId: 'new-note', folderId: 'main' }));
    function Probe() {
        useLayoutUrlActions({
            folders: [],
            isFolderLoading: false,
            folderId: undefined,
            notes: [],
            createNote,
            openSearch,
            openToday,
            canEdit: useCanEditAnswer(),
            openCollaborate: vi.fn(),
        });
        return null;
    }
    root = createRoot(document.createElement('div'));
    await act(async () => {
        root.render(createElement(MemoryRouter, { initialEntries: [url] }, createElement(Probe)));
    });
    return { openSearch, openToday, createNote };
}

afterEach(async () => {
    await act(async () => root.unmount());
    setCanEdit(true);
});

describe('useLayoutUrlActions deep link actions', () => {
    it('opens today once', async () => {
        const { openToday } = await mount('/?action=today');
        expect(openToday).toHaveBeenCalledTimes(1);
    });

    it('waits for the entitlement before opening today (#1176)', async () => {
        setCanEdit(undefined);
        const { openToday } = await mount('/?action=today');
        expect(openToday).not.toHaveBeenCalled();
        await act(async () => setCanEdit(false));
        expect(openToday).toHaveBeenCalledTimes(1);
    });

    it('makes one blank note, with its title focused (#1696)', async () => {
        const { createNote } = await mount('/?action=new');
        expect(createNote).toHaveBeenCalledTimes(1);
        expect(takeNewNote('new-note')).toBe(true);
    });

    it('waits for the entitlement, and makes no note once the trial ended (#1696)', async () => {
        setCanEdit(undefined);
        const { createNote } = await mount('/?action=new');
        await act(async () => setCanEdit(false));
        expect(createNote).not.toHaveBeenCalled();
    });

    it('opens the search with the query', async () => {
        const { openSearch } = await mount('/?action=search&q=trip');
        expect(openSearch).toHaveBeenCalledWith(true, 'trip');
    });

    it('opens an empty search without a query', async () => {
        const { openSearch } = await mount('/?action=search');
        expect(openSearch).toHaveBeenCalledWith(true);
    });

    // With the router the app has: on a phone the search owns a history entry (#822), which the
    // cleanup of the URL took away again, so the search closed as it opened (#1106).
    it('leaves the search open on a phone, over a URL without the action', async () => {
        window.innerWidth = 393;
        window.history.replaceState(null, '', '/main');
        let query: string | undefined;
        let navigate!: ReturnType<typeof useNavigate>;
        function Search({ open, close }: { open: boolean; close: () => void }) {
            useOverlayHistory(open, close);
            return null;
        }
        function Layout() {
            const [search, setSearch] = useState<string>();
            query = search;
            navigate = useNavigate();
            useLayoutUrlActions({
                folders: [],
                isFolderLoading: false,
                folderId: undefined,
                notes: [],
                createNote: vi.fn(),
                openSearch: (_open, q) => setSearch(q),
                openToday: vi.fn(),
                canEdit: true,
                openCollaborate: vi.fn(),
            });
            return createElement(Search, { open: search !== undefined, close: () => setSearch(undefined) });
        }
        root = createRoot(document.createElement('div'));
        await act(async () => root.render(createElement(BrowserRouter, null, createElement(Layout))));
        await act(async () => navigate('/?action=search&q=trip'));

        expect(query).toBe('trip');
        expect(window.location.pathname + window.location.search).toBe('/');
        await act(async () => window.history.back());
        await vi.waitFor(() => expect(query).toBeUndefined());
        expect(window.location.pathname + window.location.search).toBe('/');
    });
});

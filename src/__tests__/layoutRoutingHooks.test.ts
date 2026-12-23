// @vitest-environment happy-dom
/**
 * The layout's tab ↔ URL sync and URL action params live in two hooks. These
 * pin the behaviour the layout relies on: closing the active tab lands on its
 * neighbour, and `?action=search|collaborate` drops the param and then opens
 * the matching UI.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { createElement as h, act, useState } from 'react';
import { createRoot } from 'react-dom/client';

const mocks = vi.hoisted(() => ({
    getAppState: vi.fn<(key: string) => Promise<unknown>>(async () => null),
    navigate: vi.fn(),
    setSearchParams: vi.fn(),
    search: '',
}));
vi.mock('@/lib/db', () => ({ getAppState: mocks.getAppState }));
vi.mock('react-router-dom', () => ({
    useNavigate: () => mocks.navigate,
    useLocation: () => ({ pathname: '/' }),
    // Stable per search string, like react-router's memoized searchParams.
    useSearchParams: () => [searchParamsFor(mocks.search), mocks.setSearchParams],
}));
const paramsCache = new Map<string, URLSearchParams>();
function searchParamsFor(search: string) {
    if (!paramsCache.has(search)) paramsCache.set(search, new URLSearchParams(search));
    return paramsCache.get(search)!;
}

import { useTabRouting } from '@/hooks/useTabRouting';
import { useLayoutUrlActions } from '@/hooks/useLayoutUrlActions';
import { TABS_STORAGE_KEY } from '@/lib/storage';
import type { NoteListEntry } from '@/types';

const note = (docId: string, folderId = 'f1') =>
    ({ docId, title: docId, preview: '', metadata: { folderId } }) as unknown as NoteListEntry;
const NOTES = [note('a'), note('b'), note('c')];

beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    localStorage.clear();
    vi.clearAllMocks();
    mocks.getAppState.mockResolvedValue(null);
    mocks.search = '';
});

async function mount(render: () => void) {
    function Probe() {
        render();
        return null;
    }
    const el = document.createElement('div');
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => { root.render(h(Probe)); });
    return async () => { await act(async () => root.unmount()); el.remove(); };
}

describe('useTabRouting', () => {
    it('opens the note in the URL as the active tab', async () => {
        let api: ReturnType<typeof useTabRouting> | null = null;
        const unmount = await mount(() => {
            api = useTabRouting({ noteId: 'b', folderId: 'f1', notes: NOTES, isNotesLoading: false });
        });

        expect(api!.activeTabId).toBe('b');
        expect(api!.openTabs.map((t) => t.docId)).toEqual(['b']);

        await unmount();
    });

    it('navigates to the right neighbour when the active tab closes', async () => {
        localStorage.setItem(TABS_STORAGE_KEY, JSON.stringify({
            openTabs: NOTES.map((n) => ({ docId: n.docId, title: n.title })),
            activeTabId: 'b',
        }));
        let api: ReturnType<typeof useTabRouting> | null = null;
        const unmount = await mount(() => {
            api = useTabRouting({ noteId: 'b', folderId: 'f1', notes: NOTES, isNotesLoading: false });
        });

        await act(async () => api!.handleTabClose('b'));

        expect(mocks.navigate).toHaveBeenCalledWith('/f1/c', { viewTransition: true });
        expect(api!.openTabs.map((t) => t.docId)).toEqual(['a', 'c']);
        expect(api!.activeTabId).toBe('c');

        await unmount();
    });

    it('replaces the history entry when the open note is archived or trashed away', async () => {
        localStorage.setItem(TABS_STORAGE_KEY, JSON.stringify({
            openTabs: NOTES.map((n) => ({ docId: n.docId, title: n.title })),
            activeTabId: 'b',
        }));
        let api: ReturnType<typeof useTabRouting> | null = null;
        const unmount = await mount(() => {
            api = useTabRouting({ noteId: 'b', folderId: 'f1', notes: NOTES, isNotesLoading: false });
        });

        await act(async () => api!.handleTabClose('b', { leaving: true }));

        expect(mocks.navigate).toHaveBeenCalledWith('/f1/c', { replace: true, viewTransition: true });

        await unmount();
    });
});

describe('useLayoutUrlActions', () => {
    const options = {
        folders: [{ id: 'f1' }],
        isFolderLoading: false,
        folderId: 'f1',
        notes: NOTES,
        createNote: vi.fn(async () => ({ docId: 'new', folderId: 'f1' })),
        openToday: vi.fn(async () => {}),
        canEdit: true,
    };

    it('opens search for ?action=search and removes the param', async () => {
        mocks.search = '?action=search';
        const openSearch = vi.fn();
        let rerender = () => {};
        const unmount = await mount(() => {
            const [, setTick] = useState(0);
            rerender = () => setTick((t) => t + 1);
            useLayoutUrlActions({ ...options, openSearch, openCollaborate: vi.fn() });
        });

        const update = mocks.setSearchParams.mock.calls[0][0] as (p: URLSearchParams) => URLSearchParams;
        expect(update(new URLSearchParams('?action=search&tag=x')).toString()).toBe('tag=x');
        expect(openSearch).not.toHaveBeenCalled();
        mocks.search = '?tag=x';
        await act(async () => rerender());
        expect(openSearch).toHaveBeenCalledExactlyOnceWith(true);

        await unmount();
    });

    it('opens the collaborate dialog for ?action=collaborate&noteId=', async () => {
        mocks.search = '?action=collaborate&noteId=c';
        const openCollaborate = vi.fn();
        let rerender = () => {};
        const unmount = await mount(() => {
            const [, setTick] = useState(0);
            rerender = () => setTick((t) => t + 1);
            useLayoutUrlActions({ ...options, openSearch: vi.fn(), openCollaborate });
        });

        expect(mocks.setSearchParams).toHaveBeenCalled();
        mocks.search = '';
        await act(async () => rerender());
        expect(openCollaborate).toHaveBeenCalledExactlyOnceWith(NOTES[2]);

        await unmount();
    });

    it('opens the collaborate dialog once the notes load after the redirect', async () => {
        mocks.search = '?action=collaborate&noteId=c';
        const openCollaborate = vi.fn();
        const openSearch = vi.fn();
        let notes: NoteListEntry[] = [];
        let rerender = () => {};
        const unmount = await mount(() => {
            const [, setTick] = useState(0);
            rerender = () => setTick((t) => t + 1);
            useLayoutUrlActions({ ...options, notes, openSearch, openCollaborate });
        });
        expect(openCollaborate).not.toHaveBeenCalled();

        notes = NOTES;
        await act(async () => rerender());
        mocks.search = '';
        await act(async () => rerender());

        expect(openCollaborate).toHaveBeenCalledWith(NOTES[2]);
        await unmount();
    });
});

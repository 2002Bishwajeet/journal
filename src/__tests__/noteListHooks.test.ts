// @vitest-environment happy-dom
/**
 * The layout's note list and note actions live in two hooks. These pin the
 * behaviour the layout relies on: which list each route shows, deleting the
 * open note opens its neighbour, creating a note from a pseudo-folder lands in
 * Main, and opening a note keeps the tag filter.
 */
import { describe, it, expect, afterEach, beforeEach, vi } from 'vitest';
import { createElement as h, act } from 'react';
import { createRoot } from 'react-dom/client';

const mocks = vi.hoisted(() => ({
    navigate: vi.fn(),
    toast: vi.fn(),
    toastError: vi.fn(),
    trashNote: vi.fn<(id: string) => Promise<void>>(async () => {}),
    restoreNote: vi.fn<(id: string) => Promise<void>>(async () => {}),
    createNote: vi.fn(async (p: { folderId?: string; tags?: string[] }) => ({ docId: 'new', folderId: p.folderId ?? '' })),
    moveNote: vi.fn<(docId: string, folderId: string) => Promise<boolean>>(async () => true),
    lists: {} as Record<string, unknown[]>,
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('sonner', () => ({ toast: Object.assign(mocks.toast, { error: mocks.toastError }) }));
vi.mock('@/hooks/useMoveNote', () => ({ useMoveNote: () => mocks.moveNote }));
vi.mock('@/hooks/useFolders', () => ({
    resolveNoteFolderId: (folderId: string | undefined, folders: ReadonlyArray<{ id: string }>) =>
        folderId && folders.some((f) => f.id === folderId) ? folderId : 'main',
}));
vi.mock('@/lib/homebase/config', () => ({
    MAIN_FOLDER_ID: 'main',
    PSEUDO_FOLDERS: { trash: 'trash', archive: 'archive', shared: 'shared' },
}));
const list = (key: string) => ({ data: mocks.lists[key], isLoading: key === 'loading' });
const mutation = (fn: unknown) => ({ mutateAsync: fn });
vi.mock('@/hooks/useNotes', () => ({
    useNotesByFolder: (folderId: string | undefined) => list(`folder:${folderId}`),
    useNoteCounts: () => ({ trashed: 1, archived: 2, collaborative: 3 }),
    useCollaborativeNotes: (enabled: boolean) => list(enabled ? 'shared' : 'off'),
    useTrashedNotes: (enabled: boolean) => list(enabled ? 'trash' : 'off'),
    useArchivedNotes: (enabled: boolean) => list(enabled ? 'archive' : 'off'),
    useNotes: () => ({
        createNote: mutation(mocks.createNote),
        deleteNote: mutation(vi.fn(async () => {})),
        trashNote: mutation(mocks.trashNote),
        restoreNote: mutation(mocks.restoreNote),
        archiveNote: mutation(vi.fn(async () => {})),
        unarchiveNote: mutation(vi.fn(async () => {})),
        emptyTrash: mutation(vi.fn(async () => {})),
    }),
}));
vi.mock('@/hooks/useTags', () => ({
    useNotesByTag: (tag: string | null) => list(tag ? `tag:${tag}` : 'off'),
}));

const refreshSearch = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useSavedSearchNotes', () => ({
    useSavedSearchNotes: (search?: { id: string }) => ({ notes: search ? [{ docId: `found-by-${search.id}` }] : [], isLoading: false, refresh: refreshSearch }),
}));

import { useNoteListView } from '@/hooks/useNoteListView';
import { useNoteActions } from '@/hooks/useNoteActions';
import { closeKeyboard } from '@/lib/newNoteFocus';
import type { NoteListEntry } from '@/types';

const note = (docId: string, folderId = 'f1') =>
    ({ docId, title: docId, preview: '', metadata: { folderId } }) as unknown as NoteListEntry;
const NOTES = [note('a'), note('b'), note('c')];

beforeEach(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    vi.clearAllMocks();
    mocks.trashNote.mockResolvedValue(undefined);
    mocks.lists = {
        'folder:f1': [note('f')],
        'folder:shared': [note('fs')],
        'folder:trash': [note('ft')],
        'folder:undefined': [note('fu')],
        shared: [note('s')],
        trash: [note('t')],
        archive: [note('r')],
        'tag:x': [note('x')],
    };
});

async function renderHook<T>(hook: () => T) {
    const result = { current: null as T | null };
    function Probe() {
        result.current = hook();
        return null;
    }
    const el = document.createElement('div');
    const root = createRoot(el);
    const rerender = async () => act(async () => { root.render(h(Probe)); });
    await rerender();
    return { api: () => result.current!, rerender, unmount: async () => act(async () => root.unmount()) };
}

describe('useNoteListView', () => {
    const view = async (folderId: string | undefined, selectedTag: string | null = null) => {
        const { api, unmount } = await renderHook(() => useNoteListView({ folderId, selectedTag, folders: [] }));
        const value = api();
        await unmount();
        return { ids: value.notes.map((n) => n.docId), isManagementView: value.isManagementView, counts: value.counts };
    };

    it('shows the folder list for a folder route', async () => {
        expect(await view('f1')).toMatchObject({ ids: ['f'], isManagementView: false });
    });

    it('shows the shared list for /shared', async () => {
        expect(await view('shared')).toMatchObject({ ids: ['s'], isManagementView: false });
    });

    it('shows the tag list when a tag is selected', async () => {
        expect((await view(undefined, 'x')).ids).toEqual(['x']);
    });

    it('shows the notes of a saved search, also with one of them open', async () => {
        const savedSearch = { id: 's1', name: 'Soup', query: 'soup' };
        const { api, unmount } = await renderHook(() => useNoteListView({ folderId: 'f1', selectedTag: null, savedSearch, folders: [] }));
        expect(api().notes.map((n) => n.docId)).toEqual(['found-by-s1']);
        expect(api().refreshSearch).toBe(refreshSearch);
        await unmount();
    });

    it('shows Trash and Archive as management views', async () => {
        expect(await view('trash')).toMatchObject({ ids: ['t'], isManagementView: true });
        expect(await view('archive')).toMatchObject({ ids: ['r'], isManagementView: true });
    });

    it('returns the sidebar badge counts', async () => {
        expect((await view('f1')).counts).toEqual({ trashed: 1, archived: 2, collaborative: 3 });
    });
});

describe('useNoteActions', () => {
    const options = {
        folderId: 'f1',
        noteId: 'b',
        selectedTag: null,
        notes: NOTES,
        folders: [{ id: 'f1' }],
        closeTab: vi.fn(),
        handleTabClose: vi.fn(),
    };
    const actions = (overrides: Partial<Parameters<typeof useNoteActions>[0]> = {}) =>
        renderHook(() => useNoteActions({ ...options, ...overrides }));

    it('trashes the open note and opens the next one in its place in history', async () => {
        const closeTab = vi.fn();
        const { api, unmount } = await actions({ closeTab });
        await act(async () => api().deleteAndSelectNeighbour('b'));

        expect(closeTab).toHaveBeenCalledWith('b');
        expect(mocks.trashNote).toHaveBeenCalledWith('b');
        expect(mocks.navigate).toHaveBeenCalledWith('/f1/c', { replace: true, viewTransition: true });
        await unmount();
    });

    it('follows the open note into the folder it was moved to, keeping the tag filter', async () => {
        const { api, unmount } = await actions({ selectedTag: 'work' });
        await act(async () => api().moveToFolder('b', 'f2'));

        expect(mocks.moveNote).toHaveBeenCalledWith('b', 'f2');
        expect(mocks.navigate).toHaveBeenCalledWith('/f2/b?tag=work', { viewTransition: true });
        await unmount();
    });

    it("doesn't navigate when a note that isn't open is moved, or the move didn't happen", async () => {
        const { api, unmount } = await actions();
        await act(async () => api().moveToFolder('a', 'f2'));
        mocks.moveNote.mockResolvedValueOnce(false);
        await act(async () => api().moveToFolder('b', 'f2'));

        expect(mocks.moveNote).toHaveBeenCalledTimes(2);
        expect(mocks.navigate).not.toHaveBeenCalled();
        await unmount();
    });

    it('opens the previous note when the last one is deleted, and the folder when none is left', async () => {
        const last = await actions({ noteId: 'c' });
        await act(async () => last.api().deleteAndSelectNeighbour('c'));
        expect(mocks.navigate).toHaveBeenCalledWith('/f1/b', { replace: true, viewTransition: true });
        await last.unmount();

        const only = await actions({ noteId: 'a', notes: [note('a')] });
        await act(async () => only.api().deleteAndSelectNeighbour('a'));
        expect(mocks.navigate).toHaveBeenLastCalledWith('/f1', { replace: true });
        await only.unmount();
    });

    it('pops the trashed note off history when no note is left, so Back never reopens it', async () => {
        window.history.replaceState({ idx: 2 }, '');
        const only = await actions({ noteId: 'a', notes: [note('a')] });
        await act(async () => only.api().deleteAndSelectNeighbour('a'));
        expect(mocks.navigate).toHaveBeenLastCalledWith(-1);
        window.history.replaceState(null, '');
        await only.unmount();
    });

    it("doesn't navigate when a note that isn't open is deleted, or trashing fails", async () => {
        const { api, unmount } = await actions();
        await act(async () => api().deleteAndSelectNeighbour('a'));
        mocks.trashNote.mockRejectedValueOnce(new Error('offline'));
        await act(async () => api().deleteAndSelectNeighbour('b'));

        expect(mocks.navigate).not.toHaveBeenCalled();
        expect(mocks.toastError).toHaveBeenCalledWith("Couldn't move note to Trash");
        await unmount();
    });

    describe('trashWithUndo (#1715)', () => {
        type ToastOptions = { duration: number; action: { label: string; onClick: () => void } };
        const shownToast = () => mocks.toast.mock.calls[0] as [string, ToastOptions];

        it('shows Moved to Trash with Undo once the note has moved, and stays at least 5 seconds', async () => {
            let moved = () => {};
            mocks.trashNote.mockReturnValueOnce(new Promise<void>((resolve) => { moved = resolve; }));
            const { api, unmount } = await actions();
            await act(async () => { void api().trashWithUndo('a'); });
            expect(mocks.trashNote).toHaveBeenCalledWith('a');
            expect(mocks.toast).not.toHaveBeenCalled();

            await act(async () => moved());
            const [text, { duration, action }] = shownToast();
            expect(text).toBe('Moved to Trash');
            expect(action.label).toBe('Undo');
            expect(duration).toBeGreaterThanOrEqual(5000);
            await unmount();
        });

        it.each(['a', 'b'])('Undo restores the note, also when it was the open note (%s; b is open)', async (id) => {
            const { api, unmount } = await actions();
            await act(async () => api().trashWithUndo(id));
            expect(mocks.restoreNote).not.toHaveBeenCalled();
            await act(async () => shownToast()[1].action.onClick());

            expect(mocks.restoreNote).toHaveBeenCalledTimes(1);
            expect(mocks.restoreNote).toHaveBeenCalledWith(id);
            await unmount();
        });

        it('a failed move says so and offers no Undo', async () => {
            mocks.trashNote.mockRejectedValueOnce(new Error('offline'));
            const { api, unmount } = await actions();
            await act(async () => api().trashWithUndo('b'));

            expect(mocks.toastError).toHaveBeenCalledWith("Couldn't move note to Trash");
            expect(mocks.toast).not.toHaveBeenCalled();
            expect(mocks.navigate).not.toHaveBeenCalled();
            await unmount();
        });
    });

    it('creates a note in Main from a pseudo-folder and opens it', async () => {
        const { api, unmount } = await actions({ folderId: 'trash' });
        await act(async () => api().createAndOpen('trash'));

        expect(mocks.createNote).toHaveBeenCalledWith({ folderId: 'main', tags: [] });
        expect(mocks.navigate).toHaveBeenCalledWith('/main/new');
        await unmount();
    });

    it('read-only (#1176): creates nothing (the tray, a shortcut or a stray button)', async () => {
        const { setCanEdit } = await import('@/hooks/useCanEdit');
        setCanEdit(false);
        const { api, unmount } = await actions({ folderId: 'main' });
        await act(async () => api().createAndOpen('main'));
        setCanEdit(true);

        expect(mocks.createNote).not.toHaveBeenCalled();
        expect(mocks.navigate).not.toHaveBeenCalled();
        await unmount();
    });

    describe('the keyboard for a new note on a phone (#1730)', () => {
        const helper = () => document.querySelector('body > textarea');
        beforeEach(() => vi.stubGlobal('innerWidth', 393));
        afterEach(() => {
            closeKeyboard();
            vi.unstubAllGlobals();
        });

        it('focuses a field inside the New note tap, and keeps it until the note opens', async () => {
            const route = { noteId: undefined as string | undefined };
            const { api, rerender, unmount } = await renderHook(() => useNoteActions({ ...options, ...route }));
            await act(async () => {
                const created = api().createAndOpen('f1');
                expect(helper()).not.toBeNull();
                expect(document.activeElement).toBe(helper());
                await created;
            });
            route.noteId = 'new';
            await rerender();
            expect(document.activeElement).toBe(helper());
            await unmount();
        });

        it("closes the keyboard when the note can't be made", async () => {
            mocks.createNote.mockRejectedValueOnce(new Error('disk full'));
            const { api, unmount } = await actions();
            await act(async () => expect(api().createAndOpen('f1')).rejects.toThrow('disk full'));
            expect(helper()).toBeNull();
            expect(document.activeElement).toBe(document.body);
            await unmount();
        });

        it('closes the keyboard when the user goes back before the note loads', async () => {
            const route = { noteId: undefined as string | undefined };
            const { api, rerender, unmount } = await renderHook(() => useNoteActions({ ...options, ...route }));
            await act(async () => api().createAndOpen('f1'));
            route.noteId = 'new';
            await rerender();
            route.noteId = undefined;
            await rerender();
            expect(helper()).toBeNull();
            expect(document.activeElement).toBe(document.body);
            await unmount();
        });

        it('adds no helper field on desktop', async () => {
            vi.stubGlobal('innerWidth', 1280);
            const { api, unmount } = await actions();
            await act(async () => {
                const created = api().createAndOpen('f1');
                expect(helper()).toBeNull();
                await created;
            });
            await unmount();
        });
    });

    it('tags a note created from a tag list', async () => {
        const { api, unmount } = await actions({ folderId: undefined, selectedTag: 'work' });
        await act(async () => api().createAndOpen(undefined));

        expect(mocks.createNote).toHaveBeenCalledWith({ folderId: 'main', tags: ['work'] });
        await unmount();
    });

    it('keeps the saved search when a note is opened, moved or deleted', async () => {
        const notes = [note('a', 'f1'), note('b', 'f9')];
        const { api, unmount } = await actions({ savedSearchId: 's1', noteId: 'a', notes });
        api().selectNote('b');
        expect(mocks.navigate).toHaveBeenLastCalledWith('/f9/b?search=s1');
        await act(async () => api().moveToFolder('a', 'f2'));
        expect(mocks.navigate).toHaveBeenLastCalledWith('/f2/a?search=s1', { viewTransition: true });
        await act(async () => api().deleteAndSelectNeighbour('a'));
        expect(mocks.navigate).toHaveBeenLastCalledWith('/f9/b?search=s1', { replace: true, viewTransition: true });
        await act(async () => api().deleteAndSelectNeighbour('a', { openNeighbour: false }));
        expect(mocks.navigate).toHaveBeenLastCalledWith('/?search=s1', { replace: true });
        await unmount();
    });

    it("opens a note in its own folder and keeps the tag filter", async () => {
        const { api, unmount } = await actions({
            folderId: undefined,
            selectedTag: 'x y',
            notes: [note('t1', 'f9')],
        });
        api().selectNote('t1');

        expect(mocks.navigate).toHaveBeenCalledWith('/f9/t1?tag=x%20y');
        await unmount();
    });
});

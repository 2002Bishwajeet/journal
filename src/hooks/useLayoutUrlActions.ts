import { useEffect, useRef } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { resolveNoteFolderId } from '@/hooks/useFolders';
import { markNewNote } from '@/lib/newNoteFocus';
import type { NoteListEntry } from '@/types';

interface UseLayoutUrlActionsOptions {
    folders: ReadonlyArray<{ id: string }>;
    isFolderLoading: boolean;
    folderId: string | undefined;
    notes: NoteListEntry[];
    createNote: (folderId: string) => Promise<{ docId: string; folderId: string }>;
    openSearch: (open: boolean, query?: string) => void;
    openToday: () => Promise<void>;
    /** useCanEditAnswer(): ?action=new and ?action=today wait while it is undefined, as both may create a note (#1176). */
    canEdit: boolean | undefined;
    openCollaborate: (note: NoteListEntry) => void;
}

/**
 * URL action params (`?action=search|new|today|collaborate`, from PWA shortcuts and
 * permission redirects).
 */
export function useLayoutUrlActions({
    folders,
    isFolderLoading,
    folderId,
    notes,
    createNote,
    openSearch,
    openToday,
    canEdit,
    openCollaborate,
}: UseLayoutUrlActionsOptions): void {
    const navigate = useNavigate();
    const [searchParams, setSearchParams] = useSearchParams();
    const action = searchParams.get('action');

    const notesRef = useRef(notes);
    useEffect(() => {
        notesRef.current = notes;
    }, [notes]);
    // ?action=collaborate waits for the notes: after the permission redirect the
    // app reloads, and they arrive from PGlite after the first run of the effect.
    const hasNotes = notes.length > 0;

    // One note per ?action=new: the effect re-runs mid-await (folders/searchParams
    // change, StrictMode). Reset once `action` clears.
    const handledNewNoteRef = useRef(false);
    // Same for ?action=today (journal://today, #1093): opening it navigates away.
    const handledTodayRef = useRef(false);
    // What to open once `action` clears. On a phone it pushes a history entry of its own, and
    // the cleanup below would replace that one, which closes it again (#1106).
    const openRef = useRef<(() => void) | null>(null);

    // Handle URL action params (PWA shortcuts, permission redirects)
    useEffect(() => {
        if (!action) {
            handledNewNoteRef.current = false;
            handledTodayRef.current = false;
            openRef.current?.();
            openRef.current = null;
            return;
        }

        const handleAction = async () => {
            if (action === 'search') {
                const query = searchParams.get('q');
                openRef.current = () => (query ? openSearch(true, query) : openSearch(true));
            // Read-only (#1176): no note, only the cleanup below.
            } else if (action === 'new' && canEdit !== false) {
                // Cold start: wait for folders, or resolveNoteFolderId falls back to Main.
                if (isFolderLoading || canEdit === undefined || handledNewNoteRef.current) return;
                handledNewNoteRef.current = true;

                const targetFolderId = resolveNoteFolderId(folderId, folders);
                const { docId, folderId: newFolderId } = await createNote(targetFolderId);
                markNewNote(docId);
                // The new URL has no ?action, so skip the setSearchParams cleanup
                // below: it would resolve against the stale pathname and overwrite
                // this entry, bouncing back to "/".
                navigate(`/${newFolderId}/${docId}`, {
                    replace: true,
                    viewTransition: true,
                });
                return;
            } else if (action === 'today') {
                if (canEdit === undefined || handledTodayRef.current) return;
                handledTodayRef.current = true;
                // openToday navigates to the note, which drops ?action.
                await openToday();
                return;
            } else if (action === 'collaborate') {
                const collaborateNoteId = searchParams.get('noteId');
                if (collaborateNoteId) {
                    const currentNotes = notesRef.current;
                    if (currentNotes.length === 0) return;
                    const note = currentNotes.find((n) => n.docId === collaborateNoteId);
                    if (note) {
                        openRef.current = () => openCollaborate(note);
                    }
                }
            }

            setSearchParams(
                (params: URLSearchParams) => {
                    params.delete('action');
                    params.delete('q');
                    params.delete('noteId');
                    return params;
                },
                { replace: true },
            );
        };

        handleAction();
    }, [
        action,
        folders,
        isFolderLoading,
        folderId,
        createNote,
        navigate,
        setSearchParams,
        searchParams,
        openSearch,
        openToday,
        canEdit,
        openCollaborate,
        hasNotes,
    ]);
}

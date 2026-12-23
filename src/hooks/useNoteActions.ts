import { useCallback, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { useNotes } from '@/hooks/useNotes';
import { useMoveNote } from '@/hooks/useMoveNote';
import { resolveNoteFolderId } from '@/hooks/useFolders';
import type { NoteListEntry } from '@/types';
import { slideNavigate } from '@/lib/navDirection';
import { closeKeyboardUnlessNew, createNewNote } from '@/lib/newNoteFocus';
import { useBackTo } from '@/hooks/useBackTo';
import { getCanEdit } from '@/hooks/useCanEdit';

interface UseNoteActionsOptions {
    folderId: string | undefined;
    noteId: string | undefined;
    selectedTag: string | null;
    savedSearchId?: string;
    /** The note list currently shown — used to pick a deleted note's neighbour. */
    notes: NoteListEntry[];
    folders: ReadonlyArray<{ id: string }>;
    /** Closes a tab without navigating. */
    closeTab: (docId: string) => void;
    /** Closes a tab and leaves it if it's the open note. */
    handleTabClose: (docId: string, opts?: { leaving?: boolean }) => void;
}

/**
 * Note actions for the layout's note list, Trash/Archive views and dialogs:
 * opening a note from the list (keeping a tag filter or saved search), trash/archive
 * transitions with user-visible error feedback, delete then open
 * the neighbour, and create then open.
 */
export function useNoteActions({
    folderId,
    noteId,
    selectedTag,
    savedSearchId,
    notes,
    folders,
    closeTab,
    handleTabClose,
}: UseNoteActionsOptions) {
    const navigate = useNavigate();
    const backTo = useBackTo();
    const moveNote = useMoveNote();

    const {
        createNote: { mutateAsync: createNote },
        deleteNote: { mutateAsync: deleteNote },
        trashNote: { mutateAsync: trashNote },
        restoreNote: { mutateAsync: restoreNote },
        archiveNote: { mutateAsync: archiveNote },
        unarchiveNote: { mutateAsync: unarchiveNote },
        emptyTrash: { mutateAsync: emptyTrashMutation },
    } = useNotes();

    // Back, or another screen, before the new note's title is ready (#1730).
    useEffect(() => closeKeyboardUnlessNew(noteId), [folderId, noteId, selectedTag, savedSearchId]);

    // Trash / Archive actions — stable handlers with user-visible error feedback.
    const restoreFromTrash = useCallback(
        (id: string) => {
            restoreNote(id).catch(() => toast.error("Couldn't restore note"));
        },
        [restoreNote],
    );
    const deleteForever = useCallback(
        (id: string) => {
            // Close any open tab first so the editor can't resurrect the note via a debounced save.
            closeTab(id);
            deleteNote(id).catch(() => toast.error("Couldn't delete note"));
        },
        [deleteNote, closeTab],
    );
    const emptyTrash = useCallback(() => {
        emptyTrashMutation().catch(() => toast.error("Couldn't empty Trash"));
    }, [emptyTrashMutation]);
    const unarchive = useCallback(
        (id: string) => {
            unarchiveNote(id).catch(() => toast.error("Couldn't unarchive note"));
        },
        [unarchiveNote],
    );
    const moveArchivedToTrash = useCallback(
        (id: string) => {
            closeTab(id);
            trashNote(id).catch(() => toast.error("Couldn't move note to Trash"));
        },
        [trashNote, closeTab],
    );
    const archive = useCallback(
        (note: NoteListEntry) => {
            // Archived notes leave the active list, so an open tab would flip to
            // "Note not found" — close it (and leave it, if it's the open note).
            handleTabClose(note.docId, { leaving: true });
            archiveNote(note.docId).catch(() => toast.error("Couldn't archive note"));
        },
        [archiveNote, handleTabClose],
    );

    const listParam = savedSearchId
        ? `?search=${encodeURIComponent(savedSearchId)}`
        : selectedTag
          ? `?tag=${encodeURIComponent(selectedTag)}`
          : '';
    const notePath = (id: string) => {
        const noteFolderId = listParam && notes.find((n) => n.docId === id)?.metadata.folderId;
        return `/${noteFolderId || folderId}/${id}${listParam}`;
    };

    const selectNote = (id: string) => {
        slideNavigate("forward", () => navigate(notePath(id)));
    };

    /**
     * `openNeighbour` off (a phone): the open note goes to Trash and the list shows, not the next note.
     * Resolves to whether the note moved.
     */
    const deleteAndSelectNeighbour = async (id: string, { openNeighbour = true } = {}) => {
        // Find the next note to select
        const currentIndex = notes.findIndex((n) => n.docId === id);
        let nextNoteId: string | null = null;

        if (openNeighbour && currentIndex !== -1 && notes.length > 1) {
            if (currentIndex < notes.length - 1) {
                // Select next note
                nextNoteId = notes[currentIndex + 1].docId;
            } else {
                // Select previous note if we are deleting the last one
                nextNoteId = notes[currentIndex - 1].docId;
            }
        }

        // Also close the tab if it's open
        closeTab(id);

        try {
            await trashNote(id);
        } catch {
            toast.error("Couldn't move note to Trash");
            return false;
        }

        // If the deleted note is the one currently open, leave it: Back must never reopen it.
        // The next note takes its history entry; with no next note, leave as Back would.
        if (noteId === id) {
            if (nextNoteId) {
                navigate(notePath(nextNoteId), {
                    replace: true,
                    viewTransition: true,
                });
            } else {
                backTo(listParam ? `/${listParam}` : `/${folderId}`);
            }
        }
        return true;
    };

    /** The swiped row's Trash button (#1715): no dialog, so the toast offers Undo. */
    const trashWithUndo = async (id: string) => {
        if (!(await deleteAndSelectNeighbour(id))) return;
        toast('Moved to Trash', {
            duration: 6000,
            action: { label: 'Undo', onClick: () => restoreFromTrash(id) },
        });
    };

    // Where a new note goes, typed or voice (#1258). Falls back to Main for pseudo-folder routes
    // (Trash/Archive/Shared) and unknown folder ids — see resolveNoteFolderId. In a tag list the
    // new note carries that tag.
    const newNoteTarget = (targetFolderId: string | undefined) => ({
        folderId: resolveNoteFolderId(targetFolderId, folders),
        tags: selectedTag ? [selectedTag] : [],
    });

    const createAndOpen = async (targetFolderId: string | undefined) => {
        // Read-only (#1176): the buttons are hidden; this also stops the tray's New note.
        if (!getCanEdit()) return;
        const { docId, folderId: newFolderId } = await createNewNote(() => createNote(newNoteTarget(targetFolderId)));
        if (docId) {
            slideNavigate("forward", () => navigate(`/${newFolderId}/${docId}`));
        }
    };

    /** Move a note to another folder; if it's the open note, the URL follows it there. */
    const moveToFolder = async (id: string, targetFolderId: string) => {
        if (!(await moveNote(id, targetFolderId)) || noteId !== id) return;
        navigate(`/${targetFolderId}/${id}${listParam}`, { viewTransition: true });
    };

    return {
        selectNote,
        restoreFromTrash,
        deleteForever,
        emptyTrash,
        archive,
        unarchive,
        moveArchivedToTrash,
        deleteAndSelectNeighbour,
        trashWithUndo,
        createAndOpen,
        newNoteTarget,
        moveToFolder,
    };
}

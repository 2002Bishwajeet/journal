import { useMutation } from '@tanstack/react-query';
import { useMemo } from 'react';
import {
    upsertSearchIndex,
    updateSearchIndexMetadata,
    deleteSearchIndexEntry,
    deleteDocumentUpdates,
    upsertSyncRecord,
    updateSyncStatus,
    getTrashedNotes,
    reclaimSpace,
    getSearchIndexEntry,
    isFolderPublic,
    setNoteArchivalStatusLocal,
    deleteNoteSnapshots,
    clearCachedKeyHeader,
    recordNoteRekey,
    NOTE_LIST_SQL,
    NOTE_ROW_KEY,
    NOTE_COUNTS_SQL,
    toNoteListEntry,
    type NoteListRow,
    type NoteCountsRow,
} from '@/lib/db';
import { getNewId } from '@/lib/utils';
import {
    createNoteWithContentInDb,
    type CreateNoteResult,
    type CreateNoteWithContentParams,
} from '@/lib/notes/createNote';
import { mergeShareCard, type ShareCardPatch } from '@/lib/share/publicCard';
import { newNoteShareFields } from '@/lib/share/sharedFolder';
import type { NoteListEntry, SearchIndexEntry, DocumentMetadata } from '@/types';
import { MAIN_FOLDER_ID, isPseudoFolder } from '@/lib/homebase';
import { useSyncService } from '@/hooks/useSyncService';
import { formatGuidId } from '@homebase-id/js-lib/helpers';
import { useLiveQuery } from './useLiveQuery';
import { useDotYouClientContext } from '@/components/auth';

interface UpdateMetadataParams {
    docId: string;
    metadata: DocumentMetadata;
}

/**
 * Subscribe to a note-list query as a PGlite live query. PGlite is the reactive
 * source — any local or sync write re-emits results, so the list updates
 * progressively with no manual invalidation.
 */
export function useLiveNoteList(
    sql: string,
    params: ReadonlyArray<unknown>,
    enabled: boolean = true,
): { data: NoteListEntry[]; isLoading: boolean } {
    const { data: rows, isLoading } = useLiveQuery<NoteListRow>(sql, params, NOTE_ROW_KEY, enabled);
    const data = useMemo(() => rows.map(toNoteListEntry), [rows]);
    return { data, isLoading };
}

export interface SetNotePublicParams {
    docId: string;
    isPublic: boolean;
    /** makeNotePublic/makeNotePrivate's result, when this toggle re-uploaded the file. */
    rekeyed?: { versionTag: string; previousVersionTag: string };
}

/**
 * Reflect public-share status locally for the list badge. The flag is already
 * persisted remotely by makeNotePublic/makeNotePrivate, so this is a LOCAL-only
 * update — we intentionally do NOT mark the note 'pending' (a normal sync push
 * could disturb the Anonymous ACL).
 */
export async function setNotePublicLocal({ docId, isPublic, rekeyed }: SetNotePublicParams): Promise<void> {
    const current = await getSearchIndexEntry(docId);
    if (!current) return;

    // Both makeNotePublic and makeNotePrivate re-upload the file, which re-keys
    // it (public = no key header at all, private = a brand-new one). The cached
    // header is now the WRONG key — validateKeyHeader only checks shape, so the
    // next push would happily encrypt the payload with it and every later read
    // would fail decryption ("OperationError" / "operation not permitted").
    // Written first: the re-upload's websocket echo follows within about a second.
    if (rekeyed) await recordNoteRekey(docId, rekeyed.previousVersionTag, rekeyed.versionTag);
    else await clearCachedKeyHeader(docId);

    const updatedMetadata = { ...current.metadata, isPublic };
    await updateSearchIndexMetadata(docId, current.title, updatedMetadata);
}

/**
 * Combined hook for managing notes.
 * Returns the live note list and mutation hooks in a single object.
 *
 * Reads are PGlite live queries (the DB is the reactive source). Mutations are
 * local-first: they write to PGlite (which updates the UI via the live query)
 * and then reconcile remotely. Soft-delete transitions (trash/archive) roll the
 * local status back if the remote push fails, since a half-applied status would
 * resurface on the next pull.
 */
export function useNotes() {
    const { deleteNoteRemote, setNoteArchivalStatusRemote } = useSyncService();

    // --- Queries (live) ---

    const query = useLiveNoteList(NOTE_LIST_SQL.active, []);

    // Local-first archival-status change with remote reconciliation + rollback.
    const applyArchivalStatus = async (docId: string, status: number) => {
        const prev = (await getSearchIndexEntry(docId))?.metadata.archivalStatus ?? 0;
        await setNoteArchivalStatusLocal(docId, status);
        try {
            await setNoteArchivalStatusRemote(docId, status);
        } catch (err) {
            // Only roll back if no concurrent transition has changed the status
            // since we wrote it — otherwise we'd clobber that transition's result
            // and leave local/remote divergent.
            const current = (await getSearchIndexEntry(docId))?.metadata.archivalStatus ?? 0;
            if (current === status) {
                await setNoteArchivalStatusLocal(docId, prev);
            }
            throw err;
        }
        // Trash drops the history (#1070), only now that the trash can no longer roll back
        if (status === 2) await deleteNoteSnapshots(docId);
    };

    // --- Mutations ---

    const createNoteMutation = useMutation<CreateNoteResult, Error, { folderId?: string; tags?: string[] }>({
        mutationFn: async ({ folderId: targetFolderId, tags = [] }) => {
            const docId = formatGuidId(getNewId());
            const now = new Date().toISOString();
            const metadata: DocumentMetadata = {
                title: 'Untitled',
                folderId: targetFolderId || MAIN_FOLDER_ID,
                tags,
                timestamps: { created: now, modified: now },
                excludeFromAI: false,
                isPinned: false,
                // A note created in a shared folder starts public (#618).
                ...newNoteShareFields({ isPublic: await isFolderPublic(targetFolderId || MAIN_FOLDER_ID) }),
            };

            const newNote: SearchIndexEntry = {
                docId,
                title: metadata.title,
                plainTextContent: '',
                metadata,
            };

            await Promise.all([
                upsertSearchIndex(newNote),
                //TODO: Should we create a sync record whne there is no content?
                // Create sync record for Homebase sync
                upsertSyncRecord({
                    localId: docId,
                    entityType: 'note',
                    syncStatus: 'pending',
                }),
            ]);

            return { docId, folderId: metadata.folderId };
        },
    });

    // Permanent delete (used from the Trash view and for emptying trash).
    // Remote-first: deleting locally before a confirmed remote delete would let
    // the orphaned remote file resurface on the next pull.
    const deleteNoteMutation = useMutation<void, Error, string>({
        mutationFn: async (docId: string) => {
            // deleteNoteRemote owns the note's sync record (#265)
            await deleteNoteRemote(docId);

            await Promise.all([
                deleteSearchIndexEntry(docId),
                deleteDocumentUpdates(docId),
            ]);
        },
    });

    // Permanently delete every trashed note.
    const emptyTrashMutation = useMutation<void, Error, void>({
        mutationFn: async () => {
            const trashed = await getTrashedNotes();
            // Delete all in parallel; one failure must not abort the rest.
            await Promise.allSettled(
                trashed.map(async (note) => {
                    await deleteNoteRemote(note.docId);
                    await Promise.all([
                        deleteSearchIndexEntry(note.docId),
                        deleteDocumentUpdates(note.docId),
                    ]);
                })
            );
            // In the background, so emptying Trash doesn't wait on it
            if (trashed.length > 0) {
                void reclaimSpace(['document_updates', 'search_index']).catch((error) =>
                    console.warn('[notes] Reclaiming space after emptying Trash failed:', error)
                );
            }
        },
    });

    const updateMetadataMutation = useMutation<void, Error, UpdateMetadataParams>({
        // A local write: offline it would otherwise wait for the network, and be lost with the page (#1691)
        networkMode: 'always',
        mutationFn: async ({ docId, metadata }) => {
            await updateSearchIndexMetadata(docId, metadata.title, metadata);
            await updateSyncStatus(docId, 'pending');
        },
    });

    const togglePinMutation = useMutation<void, Error, { docId: string; isPinned: boolean }>({
        mutationFn: async ({ docId, isPinned }) => {
            const current = await getSearchIndexEntry(docId);
            if (!current) return;

            const updatedMetadata = { ...current.metadata, isPinned };
            await updateSearchIndexMetadata(docId, current.title, updatedMetadata);
            await updateSyncStatus(docId, 'pending');
        },
    });

    const setNotePublicMutation = useMutation<void, Error, SetNotePublicParams>({
        mutationFn: setNotePublicLocal,
    });

    // Link-card edits from the share dialog. Unlike isPublic these live only in the
    // note's metadata, so mark the note pending: the next push re-uploads the card.
    const setShareCardMutation = useMutation<void, Error, { docId: string } & ShareCardPatch>({
        mutationFn: async ({ docId, ...patch }) => {
            const current = await getSearchIndexEntry(docId);
            if (!current) return;

            await updateSearchIndexMetadata(docId, current.title, mergeShareCard(current.metadata, patch));
            await updateSyncStatus(docId, 'pending');
        },
    });

    const createNoteWithContentMutation = useMutation<CreateNoteResult, Error, CreateNoteWithContentParams>({
        mutationFn: createNoteWithContentInDb,
    });

    // Soft delete — move a note to Trash (Homebase archivalStatus 2).
    // Offline it fails and rolls back, so the user hears about it; the default would wait for the network.
    const trashNoteMutation = useMutation<void, Error, string>({
        networkMode: 'always',
        mutationFn: (docId: string) => applyArchivalStatus(docId, 2),
    });

    // Restore a note from Trash (archivalStatus 0).
    const restoreNoteMutation = useMutation<void, Error, string>({
        networkMode: 'always',
        mutationFn: (docId: string) => applyArchivalStatus(docId, 0),
    });

    // Archive — move a note to the Archive (Homebase archivalStatus 1).
    const archiveNoteMutation = useMutation<void, Error, string>({
        mutationFn: (docId: string) => applyArchivalStatus(docId, 1),
    });

    // Unarchive — move a note from the Archive back to active (archivalStatus 0).
    const unarchiveNoteMutation = useMutation<void, Error, string>({
        mutationFn: (docId: string) => applyArchivalStatus(docId, 0),
    });

    return {
        get: query,
        createNote: createNoteMutation,
        createNoteWithContent: createNoteWithContentMutation,
        deleteNote: deleteNoteMutation,
        updateNote: updateMetadataMutation,
        togglePin: togglePinMutation,
        setNotePublic: setNotePublicMutation,
        setShareCard: setShareCardMutation,
        trashNote: trashNoteMutation,
        restoreNote: restoreNoteMutation,
        archiveNote: archiveNoteMutation,
        unarchiveNote: unarchiveNoteMutation,
        emptyTrash: emptyTrashMutation,
    };
}

/**
 * Live counts for the sidebar badges (trash / archive / shared). A single
 * subscription instead of three full-list subscriptions at boot — the full lists
 * are only subscribed when their view is actually open (see the `enabled` params
 * on useTrashedNotes / useArchivedNotes / useCollaborativeNotes).
 */
export function useNoteCounts(): NoteCountsRow {
    const host = useDotYouClientContext().getHostIdentity();
    const { data } = useLiveQuery<NoteCountsRow>(NOTE_COUNTS_SQL, [host], 'note-counts');
    const row = data[0];
    return {
        trashed: row?.trashed ?? 0,
        archived: row?.archived ?? 0,
        collaborative: row?.collaborative ?? 0,
    };
}

/**
 * Query hook for the Trash view — notes with archivalStatus 2 (Removed).
 * Pass enabled=false to skip the subscription when the Trash view isn't open.
 */
export function useTrashedNotes(enabled: boolean = true) {
    return useLiveNoteList(NOTE_LIST_SQL.trashed, [], enabled);
}

/**
 * Query hook for the Archive view — notes with archivalStatus 1 (Archived).
 * Pass enabled=false to skip the subscription when the Archive view isn't open.
 */
export function useArchivedNotes(enabled: boolean = true) {
    return useLiveNoteList(NOTE_LIST_SQL.archived, [], enabled);
}

/**
 * Query hook to fetch notes for a specific folder.
 * Returns lightweight NoteListEntry objects (no full content).
 */
export function useNotesByFolder(folderId: string | undefined) {
    // 'trash', 'shared' and 'archive' are pseudo-folders with their own views — skip the query.
    const enabled = !!folderId && !isPseudoFolder(folderId);
    const host = useDotYouClientContext().getHostIdentity();
    return useLiveNoteList(NOTE_LIST_SQL.byFolder, [folderId ?? '', host], enabled);
}

export function useCollaborativeNotes(enabled: boolean = true) {
    const host = useDotYouClientContext().getHostIdentity();
    return useLiveNoteList(NOTE_LIST_SQL.collaborative, [host], enabled);
}

/**
 * Backlinks for the "Linked mentions" panel — active notes whose
 * metadata.linkedNoteIds contains this note's id.
 */
export function useBacklinks(noteId: string | undefined, enabled = true) {
    return useLiveNoteList(NOTE_LIST_SQL.backlinks, [noteId ?? ''], !!noteId && enabled);
}

import type { AccessControlList, HomebaseFile, DeletedHomebaseFile } from '@homebase-id/js-lib/core';
import {
    upsertFolder,
    getFolderById,
    deleteFolder as deleteLocalFolder,
    getSearchIndexEntry,
    getAllDocIdsByFolder,
    upsertSearchIndex,
    deleteSearchIndexEntry,
    saveDocumentUpdate,
    deleteDocumentUpdates,
    replaceDocumentUpdates,
    getSyncRecord,
    upsertSyncRecord,
    markSynced,
    updateSyncStatus,
    deleteSyncRecord,
    getAppState,
    resolveSyncErrorsForEntity,
    getSyncErrorCount,
    getPullRetriesDue,
    markOnZkDrive,
} from '@/lib/db';
import { computeContentHash } from '@/lib/utils/hash';
import { serializeKeyHeader } from '@/lib/utils';
import { extractPreviewTextFromYjs } from '@/lib/yjs-utils';
import { MAIN_FOLDER_ID, MOVING_COPY_DATA_TYPE, PUBLIC_COPY_DATA_TYPE, STORAGE_KEY_LAST_SYNC, STORAGE_KEY_LAST_ZK_SYNC } from '../config';
import type { NoteFileContent, SyncProgress, SyncRecord } from '@/types';
import { stringGuidsEqual } from '@homebase-id/js-lib/helpers';
import { documentBroadcast } from '@/lib/broadcast';
import { suspendLiveQueries } from '@/hooks/useLiveQuery';
import type { SyncService } from '../SyncService';
import { notesProviderOf, type SyncContext } from './context';
import { hasChangesMissingFrom, mergeYjsDocuments, ownersFolderId, resolveNoteFolderId } from './merge';
import { isDismissedPeerNote } from './peerNotes';
import { onZkDrive } from '../noteDrive';
import { isZkEnabled } from '../zk';
import { isAgentEditor } from '@/lib/agent/attribution';

/** The part of a deleted file the handleDeleted* methods read; websocket headers satisfy it too. */
export type DeletedFileRef = { fileMetadata: { appData: { uniqueId?: string; dataType?: number } } };

/** Handlers pullChanges calls on the SyncService instance, so spies and overrides on it still apply. */
type PullHandlers = Pick<SyncService,
    'handleRemoteFolder' | 'handleDeletedFolder' | 'handleRemoteNote' | 'handleDeletedNote' | 'handleInvitation' | 'handleDeletedInvitation'>;

// A pull at least this large suspends the live list queries until it finishes,
// so PGlite doesn't re-run each one after every pulled row (#153). Smaller
// (websocket-driven) pulls stay fully live.
const BULK_PULL_THRESHOLD = 20;

/**
 * Pull remote changes to local.
 */
export async function pullChanges(
    ctx: SyncContext,
    svc: PullHandlers,
    onProgress?: (progress: SyncProgress) => void,
): Promise<{ folders: number; notes: number }> {
    const lastSync = await getAppState<number>(STORAGE_KEY_LAST_SYNC);
    const lastZkSync = isZkEnabled() ? await getAppState<number>(STORAGE_KEY_LAST_ZK_SYNC) : null;
    const { folders, notes, zkNotes = [], invitations } = await ctx.inboxProcessor.processChanges(lastSync || undefined, lastZkSync || undefined);
    // One COUNT per pull instead of an UPDATE per handled entity when nothing is unresolved
    const hadErrors = (await getSyncErrorCount()) > 0;

    let folderCount = 0;
    let noteCount = 0;
    const total = folders.length + zkNotes.length + notes.length + invitations.length;
    let current = 0;

    if (onProgress && total > 0) {
        onProgress({ phase: 'pull', current: 0, total, message: 'Fetching changes...' });
    }

    const resume = total >= BULK_PULL_THRESHOLD ? suspendLiveQueries() : null;
    try {
        // Process folders first (notes depend on folders via folderId)
        for (const remoteFolderOrDeleted of folders) {
            try {
                if (remoteFolderOrDeleted.fileState === 'deleted') {
                    await svc.handleDeletedFolder(remoteFolderOrDeleted as DeletedHomebaseFile);
                } else {
                    await svc.handleRemoteFolder(remoteFolderOrDeleted);
                }
                folderCount++;
                current++;
                if (onProgress) onProgress({ phase: 'pull', current, total, message: `Processing folder ${folderCount}/${folders.length}` });
                // Resolve any previous errors for this entity
                const id = remoteFolderOrDeleted.fileMetadata?.appData?.uniqueId;
                if (hadErrors && id) await resolveSyncErrorsForEntity(id);
            } catch (error) {
                console.error('[SyncService] Error processing remote folder:', error);
                // Track error in database
                const id = remoteFolderOrDeleted.fileMetadata?.appData?.uniqueId ?? '';
                await ctx.logSyncError(id, 'folder', 'pull', error);
            }
        }

        // Process notes (parallel with concurrency limit, like pushChanges). The zero-knowledge
        // drive's all first (#1540): the journal drive's file with the same uniqueId is its public copy.
        const PULL_CONCURRENCY = 5;
        const allNotes = zkNotes.length + notes.length;
        for (const [files, zk] of [[zkNotes, true], [notes, false]] as const) {
            for (let i = 0; i < files.length; i += PULL_CONCURRENCY) {
                const batch = files.slice(i, i + PULL_CONCURRENCY);
                const results = await Promise.allSettled(batch.map(n => n.fileState === 'deleted'
                    ? svc.handleDeletedNote(n as DeletedHomebaseFile, zk)
                    : svc.handleRemoteNote(n, zk)));

                for (let j = 0; j < results.length; j++) {
                    const result = results[j];
                    if (result.status === 'fulfilled') {
                        noteCount++;
                        current++;
                        if (onProgress) onProgress({ phase: 'pull', current, total, message: `Processing note ${noteCount}/${allNotes}` });
                        // Resolve any previous errors
                        const id = batch[j].fileMetadata?.appData?.uniqueId;
                        if (hadErrors && id) await resolveSyncErrorsForEntity(id);
                    } else {
                        console.error('[SyncService] Error processing remote note:', result.reason);
                        const id = batch[j].fileMetadata?.appData?.uniqueId ?? '';
                        await ctx.logSyncError(id, 'note', 'pull', result.reason);
                    }
                }
            }
        }

        // Retry notes whose pull failed on an earlier sync; they won't be in `notes`
        // again unless modified remotely (#147). Ids handled above are skipped.
        const seen = new Set([...zkNotes, ...notes].map(n => n.fileMetadata?.appData?.uniqueId).filter(Boolean));
        for (const id of await getPullRetriesDue()) {
            if (seen.has(id)) continue;
            try {
                const { header, zk } = await findRemoteNote(ctx, id, await getSyncRecord(id));
                if (!header) {
                    // Gone remotely; its deletion arrives through the normal pull
                    await resolveSyncErrorsForEntity(id);
                    continue;
                }
                await svc.handleRemoteNote(header, zk);
                await resolveSyncErrorsForEntity(id);
                noteCount++;
            } catch (error) {
                console.error('[SyncService] Error retrying remote note pull:', error);
                await ctx.logSyncError(id, 'note', 'pull', error);
            }
        }

        // Process invitations (collaboration sharing)
        for (const invitationOrDeleted of invitations) {
            try {
                if (invitationOrDeleted.fileState === 'deleted') {
                    await svc.handleDeletedInvitation(invitationOrDeleted as DeletedHomebaseFile);
                } else {
                    await svc.handleInvitation(invitationOrDeleted);
                }
                current++;
                if (onProgress) onProgress({ phase: 'pull', current, total, message: `Processing invitation` });
            } catch (error) {
                console.error('[SyncService] Error processing invitation:', error);
            }
        }
    } finally {
        resume?.();
    }

    return { folders: folderCount, notes: noteCount };
}

/**
 * Handle a remote folder (create or update locally).
 */
export async function handleRemoteFolder(ctx: SyncContext, remoteFile: HomebaseFile<string>): Promise<void> {
    const uniqueId = remoteFile.fileMetadata.appData.uniqueId;

    const content = await ctx.folderProvider.dsrToFolderFileContent(remoteFile, true,);
    if (!content || !uniqueId) {
        console.error(`[SyncService] Failed to convert remote folder ${remoteFile.fileId} to folder file content`);
        return;
    }
    const folderName = content?.name || 'Untitled Folder';

    const existingRecord = await getSyncRecord(uniqueId);
    // Deleted here; the remote delete is still being retried (#258)
    if (existingRecord?.syncStatus === 'pending_delete') return;

    if (!existingRecord) {
        // New folder from remote
        await upsertFolder(uniqueId, folderName, content.isPublic === true, content.locked === true);
        await upsertSyncRecord({
            localId: uniqueId,
            entityType: 'folder',
            remoteFileId: remoteFile.fileId,
            versionTag: remoteFile.fileMetadata.versionTag,
            lastSyncedAt: new Date().toISOString(),
            syncStatus: 'synced',
            encryptedKeyHeader: serializeKeyHeader(remoteFile.sharedSecretEncryptedKeyHeader),
        });
    } else {
        // Update existing - remote wins for folders (simple content), except a lock or
        // Remove lock made here and not pushed yet (#1427): it stays, and so does the pending push.
        const unpushed = existingRecord.syncStatus !== 'synced';
        const locked = unpushed ? (await getFolderById(uniqueId))?.locked ?? false : content.locked === true;
        await upsertFolder(uniqueId, folderName, content.isPublic === true, locked);
        await markSynced(uniqueId, remoteFile.fileId, remoteFile.fileMetadata.versionTag, undefined, serializeKeyHeader(remoteFile.sharedSecretEncryptedKeyHeader));
        if (unpushed) await updateSyncStatus(uniqueId, existingRecord.syncStatus);
    }
}

/**
 * Handle a deleted folder from remote.
 * Also deletes all notes in that folder locally.
 */
export async function handleDeletedFolder(deleted: DeletedFileRef): Promise<void> {
    const uniqueId = deleted.fileMetadata.appData.uniqueId;
    if (!uniqueId || uniqueId === MAIN_FOLDER_ID) return; // Never delete Main folder

    // Delete all notes in this folder locally - use indexed query instead of fetching all
    const docIds = await getAllDocIdsByFolder(uniqueId);

    for (const docId of docIds) {
        try {
            await deleteSearchIndexEntry(docId);
            await deleteDocumentUpdates(docId);
            await deleteSyncRecord(docId);
        } catch (error) {
            console.warn(`[SyncService] Failed to delete local note ${docId} from deleted folder:`, error);
        }
    }

    // Delete the folder itself
    try {
        await deleteLocalFolder(uniqueId);
    } catch {
        // Folder may not exist locally
    }
    await deleteSyncRecord(uniqueId);
}

/**
 * A note pulled before its folder (a websocket notification on a fresh device
 * lands before the first pull) falls back to Main, and the pull that brings the
 * folder would skip the note as unchanged, leaving it in Main for good.
 */
async function wasFiledBeforeItsFolder(
    uniqueId: string,
    record: SyncRecord | null,
    groupId: string | undefined,
): Promise<boolean> {
    // A pending record may hold a local move to Main that must not be undone
    if (record?.syncStatus !== 'synced' || !groupId) return false;
    if ((await resolveNoteFolderId(groupId)) === MAIN_FOLDER_ID) return false;
    return (await getSearchIndexEntry(uniqueId))?.metadata.folderId === MAIN_FOLDER_ID;
}

/**
 * A shared note whose stored ACL is missing people its content names (#897). A peer update
 * replaces the ACL with the sender's, whose server strips odinIdList (odin-core#2002).
 * Unknown, so false, when the server sent no ACL.
 */
function lostNamedViewers(content: NoteFileContent, acl: AccessControlList | undefined): boolean {
    if (!acl || !content.isCollaborative || !content.odinIds?.length) return false;
    const stored = new Set((acl.odinIdList ?? []).map((odinId) => odinId.toLowerCase()));
    return content.odinIds.some((odinId) => !stored.has(odinId));
}

/** Who a note is shared with. */
function sharingOf(from: Partial<NoteFileContent> | undefined) {
    return {
        isCollaborative: from?.isCollaborative,
        circleIds: from?.circleIds,
        odinIds: from?.odinIds,
        editorOdinIds: from?.editorOdinIds,
        recipients: from?.recipients,
        viewerCircleIds: from?.viewerCircleIds,
        viewerRecipients: from?.viewerRecipients,
    };
}

/**
 * A note's file on the server, by uniqueId (#1540): on the zero-knowledge drive when it may be
 * there (a note with no record yet may be on either), else on the journal drive.
 */
export async function findRemoteNote(
    ctx: SyncContext,
    uniqueId: string,
    record: SyncRecord | null,
): Promise<{ header: HomebaseFile<NoteFileContent> | null; zk: boolean }> {
    const zkHeader = onZkDrive(record) ? await ctx.zkNotesProvider.getNote(uniqueId, record?.authorOdinId, { decrypt: false }) : null;
    if (zkHeader || record?.zkDrive) return { header: zkHeader, zk: true };
    return { header: await ctx.notesProvider.getNote(uniqueId, record?.authorOdinId, { decrypt: false }), zk: false };
}

/**
 * Handle a remote note (create, update, or merge).
 * Uses Yjs CRDT merge for conflict resolution.
 * `zk`: the file is on the zero-knowledge drive (#1540).
 */
export async function handleRemoteNote(ctx: SyncContext, remoteFile: HomebaseFile<unknown>, zk = false): Promise<void> {
    const uniqueId = remoteFile.fileMetadata.appData.uniqueId;
    if (!uniqueId) {
        console.error(`[SyncService] Failed to convert remote note ${remoteFile.fileId} to note file content`);
        return;
    }
    const existingRecord = await getSyncRecord(uniqueId);
    // Deleted here; the remote delete is still being retried (#265)
    if (existingRecord?.syncStatus === 'pending_delete') return;
    // The journal drive's file of a note on the zero-knowledge drive is its public copy
    if (!zk && (remoteFile.fileMetadata.appData.dataType === PUBLIC_COPY_DATA_TYPE || existingRecord?.zkDrive)) return;
    // A note's copy while it moves to the zero-knowledge drive: not a note until it is checked (#1541)
    if (remoteFile.fileMetadata.appData.dataType === MOVING_COPY_DATA_TYPE) return;
    const notesProvider = notesProviderOf(ctx, zk);

    // Share-circle members can write anywhere on the owner's drive (#730), and a peer
    // update keeps the creator as sender: a note new here that someone else created
    // was planted, not shared with us. Shared-with-me notes are known locally already.
    const sender = remoteFile.fileMetadata.senderOdinId;
    if (!existingRecord && sender && sender !== ctx.hostIdentity && !(await getSearchIndexEntry(uniqueId))) {
        console.warn(`[SyncService] Skipped note ${uniqueId}: ${sender} created it on your drive`);
        return;
    }

    // Unchanged note: skip decryption and payload fetch entirely, unless it was
    // filed before its folder arrived and can be filed properly now (#365)
    if (stringGuidsEqual(remoteFile.fileMetadata.versionTag, existingRecord?.versionTag)
        && !(await wasFiledBeforeItsFolder(uniqueId, existingRecord, remoteFile.fileMetadata.appData.groupId))) {
        return;
    }
    // The note's metadata before this pull's fetches: a field edited here meanwhile is kept
    const before = existingRecord ? (await getSearchIndexEntry(uniqueId))?.metadata : undefined;

    // Use senderOdinId for peer-based fetches when the note is from another identity
    const authorOdinId = existingRecord?.authorOdinId
        || remoteFile.fileMetadata.senderOdinId
        || remoteFile.fileMetadata.originalAuthor;

    // A peer's note on their zero-knowledge drive opens through its share (#1542)
    const content = await notesProvider.dsrToContent(remoteFile, true, authorOdinId);
    if (!content) {
        // Throw so the pull loop records a sync error and retries this note (#147)
        throw new Error('Could not read remote note content');
    }
    const noteTitle = content?.title || 'Untitled';

    // Get remote Yjs blob
    const lastModified = remoteFile.fileMetadata.updated;

    // Without its named viewers the owner's note is open to everyone with access to the
    // drive: put them back at once. Throws, so the pull retries, if that fails. Not on the
    // zero-knowledge drive: its ACL stays Owner, and the shares say who reads and writes (#1542).
    const isOwnNote = !authorOdinId || authorOdinId === ctx.hostIdentity;
    // The receiver removed this shared note from their list (#682)
    if (!existingRecord && !isOwnNote && await isDismissedPeerNote(uniqueId, content)) return;
    if (isOwnNote && !zk && lostNamedViewers(content, remoteFile.serverMetadata?.accessControlList)) {
        console.warn(`[SyncService] Note ${uniqueId} lost the people it is shared with from its ACL; restoring it`);
        await notesProvider.restoreNoteAcl(uniqueId, remoteFile.fileId, content);
    }

    const remoteBlob = await notesProvider.getNotePayload(remoteFile.fileId, authorOdinId, lastModified);

    if (!existingRecord) {
        // New note from remote
        if (remoteBlob) {
            await saveDocumentUpdate(uniqueId, remoteBlob);
        }
        // Build local metadata from simplified content + groupId
        const folderId = await resolveNoteFolderId(remoteFile.fileMetadata.appData.groupId);
        const remoteTimestamp = new Date(
            remoteFile.fileMetadata.appData.userDate || Date.now()
        ).toISOString();

        const updatedAt = new Date(remoteFile.fileMetadata.updated).toISOString();

        // Extract plain text content from the Yjs blob for the note list display
        const plainTextContent = remoteBlob
            ? await extractPreviewTextFromYjs(uniqueId, remoteBlob)
            : '';

        const metadata = {
            title: noteTitle,
            folderId,
            tags: content?.tags,
            timestamps: { created: remoteTimestamp, modified: updatedAt },
            excludeFromAI: content?.excludeFromAI,
            isPinned: content?.isPinned,
            shareDescription: content?.shareDescription,
            shareIndexable: content?.shareIndexable,
            shareUnlisted: content?.shareUnlisted,
            feedPostId: content?.feedPostId,
            feedSummary: content?.feedSummary,
            isPublic: content?.isPublic,
            archivalStatus: remoteFile.fileMetadata.appData.archivalStatus ?? 0,
            isCollaborative: content?.isCollaborative,
            circleIds: content?.circleIds,
            odinIds: content?.odinIds,
            editorOdinIds: content?.editorOdinIds,
            recipients: content?.recipients,
            viewerCircleIds: content?.viewerCircleIds,
            viewerRecipients: content?.viewerRecipients,
            lastEditedBy: content?.lastEditedBy,
            shareRequest: content?.shareRequest,
            locked: content?.locked,
        };

        const contentHash = remoteBlob ? await computeContentHash(metadata, remoteBlob) : undefined;


        await upsertSearchIndex({
            docId: uniqueId,
            title: noteTitle,
            plainTextContent,
            metadata
        });
        await upsertSyncRecord({
            localId: uniqueId,
            entityType: 'note',
            remoteFileId: remoteFile.fileId,
            versionTag: remoteFile.fileMetadata.versionTag,
            lastSyncedAt: new Date().toISOString(),
            syncStatus: 'synced',
            encryptedKeyHeader: serializeKeyHeader(remoteFile.sharedSecretEncryptedKeyHeader),
            contentHash,
            authorOdinId: authorOdinId || undefined,
            globalTransitId: remoteFile.fileMetadata.globalTransitId || undefined,
            zkDrive: zk,
        });
    } else {
        // Existing note - merge Yjs documents (CRDT handles conflicts automatically)
        let plainTextContent: string | undefined;
        let mergedBlob: Uint8Array | undefined;
        if (remoteBlob) {
            mergedBlob = await mergeYjsDocuments(uniqueId, remoteBlob);
            // Atomically swap old updates for the merged state
            await replaceDocumentUpdates(uniqueId, mergedBlob);
            // Extract plain text content from the merged Yjs blob for the note list display
            plainTextContent = await extractPreviewTextFromYjs(uniqueId, mergedBlob);

            // Notify the editor that the document was updated
            documentBroadcast.notifyDocumentUpdated(uniqueId);
        }
        // Get existing document to preserve the created timestamp (if available)
        const existingDoc = await getSearchIndexEntry(uniqueId);
        // Build local metadata from simplified content + groupId
        const remoteFolderId = await resolveNoteFolderId(remoteFile.fileMetadata.appData.groupId);
        const folderId = ownersFolderId(remoteFolderId, existingDoc?.metadata.folderId, isOwnNote);
        const existingCreated = existingDoc?.metadata.timestamps?.created;
        // Fallback to remote userDate if no local created timestamp exists
        const remoteTimestamp = new Date(
            remoteFile.fileMetadata.appData.userDate || Date.now()
        ).toISOString();

        // Always use remote updated time for the modified timestamp to ensure proper date grouping
        const updatedAt = new Date(remoteFile.fileMetadata.updated).toISOString();

        // Who the owner's note is shared with is the owner's to say: a collaborator's save carries
        // what it read when the note was shared with them, which may be stale or missing (#1554)
        const by = content.lastEditedBy;
        const remoteSharing = sharingOf(content);
        // A version from before #1656 drops the named editors but keeps them in recipients (#1664).
        // This one says [] when it removes the last, so only a missing list is filled in.
        const keptEditors = isOwnNote && !content.editorOdinIds
            ? existingDoc?.metadata.editorOdinIds?.filter((id) => content.recipients?.includes(id))
            : undefined;
        const sharing = isOwnNote && existingDoc && by && by !== ctx.hostIdentity && !isAgentEditor(by)
            ? sharingOf(existingDoc.metadata)
            : { ...remoteSharing, ...(keptEditors?.length && { editorOdinIds: keptEditors }) };

        const updatedMetadata = {
            title: noteTitle,
            folderId,
            tags: content?.tags,
            timestamps: { created: existingCreated ?? remoteTimestamp, modified: updatedAt },
            excludeFromAI: content?.excludeFromAI,
            isPinned: content?.isPinned,
            shareDescription: content?.shareDescription,
            shareIndexable: content?.shareIndexable,
            shareUnlisted: content?.shareUnlisted,
            // A copy without it (from before the publish here was pushed) must not drop it:
            // the next Update on feed would publish a second post (#1414)
            feedPostId: content?.feedPostId ?? existingDoc?.metadata.feedPostId,
            feedSummary: content?.feedSummary,
            isPublic: content?.isPublic,
            archivalStatus: remoteFile.fileMetadata.appData.archivalStatus ?? 0,
            ...sharing,
            lastEditedBy: content?.lastEditedBy,
            shareRequest: content?.shareRequest,
            // A lock or Remove lock made here and not pushed yet stays, whatever the server says (#1427).
            // A note never locked or unlocked here (no flag) takes the server's: an unpushed
            // record must never drop a lock it never knew of (#1543).
            locked: existingRecord.syncStatus !== 'synced' ? (existingDoc?.metadata.locked ?? content?.locked) : content?.locked,
        };

        // Hash what the server holds, not the merged state: a merge that kept unpushed
        // local edits must not match the push's hash early-exit (#442).
        // A kept folder, feed post id or lock differs from the server's, so the next push puts it back there.
        const contentHash = remoteBlob
            ? await computeContentHash({ ...updatedMetadata, ...remoteSharing, folderId: remoteFolderId, feedPostId: content?.feedPostId, locked: content?.locked }, remoteBlob)
            : undefined;
        // Local edits the server lacks keep the note pending so the next push uploads them.
        const localAhead = existingRecord.syncStatus !== 'synced'
            || folderId !== remoteFolderId
            || updatedMetadata.feedPostId !== content?.feedPostId
            || JSON.stringify(sharing) !== JSON.stringify(remoteSharing)
            || (!!mergedBlob && !!remoteBlob && hasChangesMissingFrom(mergedBlob, remoteBlob));
        // A field edited here while this pull ran is newer than this header: keep it. The echo of this
        // device's own push used to undo a rename made right after; the next push sends what is kept.
        const now = (await getSearchIndexEntry(uniqueId))?.metadata;
        const kept = Object.fromEntries(Object.entries(now ?? {}).filter(
            ([key, value]) => JSON.stringify(value) !== JSON.stringify(before?.[key as keyof typeof before])));
        const metadata = { ...updatedMetadata, ...kept };

        // This header predates a header rewrite made here since it was fetched (a revoke
        // right after a peer's edit, #689): keep the merged content, not its metadata.
        // Checked right before the write, with no await in between.
        if (remoteFile.fileMetadata.updated <= (ctx.supersededNoteHeaders.get(uniqueId) ?? -Infinity)) return;

        await upsertSearchIndex({
            docId: uniqueId,
            title: metadata.title,
            // No remote payload: keep the stored text rather than blanking it.
            plainTextContent: plainTextContent ?? existingDoc?.plainTextContent ?? '',
            metadata
        });
        // Setting 'pending' bumps dirty_generation, so the guarded markSynced below records
        // the new versionTag/hash but leaves the status alone. Otherwise the guard still
        // keeps an edit made during this pull pending.
        if (localAhead) await updateSyncStatus(uniqueId, 'pending');
        await markSynced(uniqueId, remoteFile.fileId, remoteFile.fileMetadata.versionTag, contentHash, serializeKeyHeader(remoteFile.sharedSecretEncryptedKeyHeader), authorOdinId, remoteFile.fileMetadata.globalTransitId, existingRecord.dirtyGeneration ?? 0);
        // Known here first from its public copy (a websocket notification before the first pull)
        if (zk && !existingRecord.zkDrive) await markOnZkDrive(uniqueId);
    }
}

/**
 * Handle a deleted note from remote. `zk`: the file was on the zero-knowledge drive (#1540).
 */
export async function handleDeletedNote(ctx: SyncContext, deleted: DeletedFileRef, zk = false): Promise<void> {
    const uniqueId = deleted.fileMetadata.appData.uniqueId;
    if (!uniqueId) return;
    // A deleted public copy: the note itself is on the zero-knowledge drive
    if (!zk && deleted.fileMetadata.appData.dataType === PUBLIC_COPY_DATA_TYPE) return;
    // An unfinished copy of a moving note (#1541)
    if (zk && deleted.fileMetadata.appData.dataType === MOVING_COPY_DATA_TYPE) return;
    if (!zk && isZkEnabled()) {
        const record = await getSyncRecord(uniqueId);
        // Its public copy's delete
        if (record?.zkDrive) return;
        // Moved to the zero-knowledge drive (#1541), maybe by another device, or by the owner of a note shared
        // with us (#1542, read over peer): the old file's delete isn't the note's
        const moved = record && (record.authorOdinId && record.authorOdinId !== ctx.hostIdentity
            ? await ctx.zkNotesProvider.getNote(uniqueId, record.authorOdinId, { decrypt: false }).catch(() => null)
            : await ctx.zkNotesProvider.getNote(uniqueId, undefined, { decrypt: false }));
        if (moved && moved.fileMetadata.appData.dataType !== MOVING_COPY_DATA_TYPE) return handleRemoteNote(ctx, moved, true);
    }

    await deleteSearchIndexEntry(uniqueId);
    await deleteDocumentUpdates(uniqueId);
    await deleteSyncRecord(uniqueId);
}

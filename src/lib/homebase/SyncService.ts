import type { DotYouClient, HomebaseFile } from '@homebase-id/js-lib/core';
import { FolderDriveProvider } from './FolderDriveProvider';
import { NotesDriveProvider } from './NotesDriveProvider';
import { SavedSearchesDriveProvider } from './SavedSearchesDriveProvider';
import { InboxProcessor } from './InboxProcessor';
import {
    getSyncRecord,
    upsertSyncRecord,
    deleteSyncRecord,
    saveAppState,
    recordSyncError,
    resolveSyncErrorsForEntity,
    getNextPushRetryAt,
    getNextImageRetryAt,
    markPendingDelete,
    clearOldSyncErrors,
} from '@/lib/db';
import { JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE, STORAGE_KEY_LAST_SYNC, STORAGE_KEY_LAST_ZK_SYNC } from './config';
import { isZkEnabled } from './zk';
import { onZkDrive } from './noteDrive';
import type { SyncRecord, SyncProgress, SyncErrorEntity } from '@/types';
import { documentBroadcast } from '@/lib/broadcast';
import type { OnlineContextType } from '@/contexts/OnlineContext';
import { notesProviderOf, type SyncContext } from './sync/context';
import * as peer from './sync/peerNotes';
import * as pull from './sync/pull';
import * as push from './sync/push';
import * as images from './sync/imageUploads';
import * as merge from './sync/merge';
import * as sharedPull from './sync/sharedPull';
import * as zkMove from './sync/zkMove';
import { syncSavedSearches } from './sync/savedSearches';
import { describeSyncError, type SyncErrorInfo } from './sync/syncErrorInfo';
import { didSyncFail, isOutageError } from './sync/syncOutcome';

export { classifyPeerFetchError } from './sync/peerNotes';
export type { EnsureNoteContentStatus, EnsureNoteContentResult } from './sync/peerNotes';

export type SyncStatus = 'idle' | 'syncing' | 'error';

export interface SyncResult {
    pulled: { folders: number; notes: number };
    pushed: { folders: number; notes: number };
    errors: string[];
    /** When records skipped for push backoff can be retried (ms since epoch), #263 */
    nextRetryAt?: number;
    /** The run failed (network, sign-in or server), not just skipped or partly failed (#1170) */
    failed?: boolean;
    /** Nothing ran: another sync was in progress or the device is offline. Not an error. */
    skipped?: boolean;
}

/**
 * SyncService orchestrates bidirectional sync between PGlite and Homebase.
 *
 * Sync Flow:
 * 1. Pull remote changes (using InboxProcessor)
 * 2. Merge Yjs documents for notes (CRDT handles conflicts)
 * 3. Push local pending changes
 * 4. Process pending image uploads
 * 5. Pull and push saved searches
 *
 * The pull, push, peer-note, image-upload and merge logic lives in ./sync/;
 * the methods here delegate to it.
 */
export class SyncService {
    #ctx: SyncContext;
    #dotYouClient: DotYouClient;
    #status: SyncStatus = 'idle';
    #onlineContext: OnlineContextType;
    /** Items the running sync failed with an outage error (#1170) */
    #outages = 0;

    constructor(dotYouClient: DotYouClient, onlineContext: OnlineContextType) {
        this.#ctx = {
            folderProvider: new FolderDriveProvider(dotYouClient),
            notesProvider: new NotesDriveProvider(dotYouClient),
            zkNotesProvider: new NotesDriveProvider(dotYouClient, JOURNAL_PRIVATE_DRIVE),
            inboxProcessor: new InboxProcessor(dotYouClient),
            hostIdentity: dotYouClient.getHostIdentity(),
            supersededNoteHeaders: new Map(),
            // Called through the instance so a spy on logSyncError still sees it
            logSyncError: (...args) => this.logSyncError(...args),
        };
        this.#dotYouClient = dotYouClient;
        this.#onlineContext = onlineContext;
    }

    getStatus(): SyncStatus {
        return this.#status;
    }

    isOnline(): boolean {
        return this.#onlineContext.isOnline;
    }

    /**
     * Request all active PGliteProviders to flush pending updates to DB.
     * Uses DocumentBroadcast singleton to notify providers.
     */
    private async flushAllProviders(): Promise<void> {
        await documentBroadcast.requestFlushAndWait();
    }

    /**
     * Flush in-editor changes to the local store, then push this note to the
     * server. Called before sharing so recipients bootstrap real content rather
     * than an empty note.
     */
    async flushAndSyncNote(docId: string): Promise<void> {
        await this.flushAllProviders();
        const record = await getSyncRecord(docId);
        if (record) await this.pushNote(record);
    }

    /** The journal drive's, or with `zk` the zero-knowledge drive's (#1540). */
    getNoteProvider(zk = false): NotesDriveProvider {
        return notesProviderOf(this.#ctx, zk);
    }

    async ensurePeerNoteContent(
        docId: string,
        authorOdinId: string | undefined,
    ): Promise<peer.EnsureNoteContentResult> {
        return peer.ensurePeerNoteContent(this.#ctx, docId, authorOdinId);
    }

    async revalidatePeerNote(
        docId: string,
        authorOdinId: string | undefined,
    ): Promise<'skipped' | 'unchanged' | 'updated' | 'removed'> {
        return peer.revalidatePeerNote(this.#ctx, docId, authorOdinId);
    }

    /**
     * Full bidirectional sync with optional progress callback.
     */
    async sync(onProgress?: (progress: SyncProgress) => void): Promise<SyncResult> {
        if (this.#status === 'syncing') {
            return { pulled: { folders: 0, notes: 0 }, pushed: { folders: 0, notes: 0 }, errors: ['Sync already in progress'], skipped: true };
        }

        // Network guard - skip sync if offline
        if (!this.isOnline()) {
            return { pulled: { folders: 0, notes: 0 }, pushed: { folders: 0, notes: 0 }, errors: ['Network offline'], skipped: true };
        }

        this.#status = 'syncing';
        this.#outages = 0;
        const result: SyncResult = {
            pulled: { folders: 0, notes: 0 },
            pushed: { folders: 0, notes: 0 },
            errors: [],
        };

        try {
            // 0. Flush all active editors to ensure pending updates are saved to DB
            await this.flushAllProviders();
            await clearOldSyncErrors();

            // 1. Pull remote changes
            const pullResult = await this.pullChanges(onProgress);
            result.pulled = pullResult;

            // 2. Push local changes
            const pushResult = await this.pushChanges(onProgress);
            result.pushed = pushResult;

            // 3. Process pending image uploads. A promoted src is a local edit made
            // after step 2, so push it now or it waits for some later sync.
            const uploaded = await this.processPendingImageUploads();
            if (uploaded > 0) {
                result.pushed.notes += (await this.pushChanges(onProgress)).notes;
            }

            // 4. Save sync timestamp
            const syncTime = this.#ctx.inboxProcessor.getCurrentSyncTime();
            await saveAppState(STORAGE_KEY_LAST_SYNC, syncTime);
            if (isZkEnabled()) await saveAppState(STORAGE_KEY_LAST_ZK_SYNC, syncTime);

            // 5. Saved searches
            const savedSearches = await syncSavedSearches(this.#ctx, new SavedSearchesDriveProvider(this.#dotYouClient));

            // 6. Report when the pushes and image uploads skipped for backoff can be retried (#263, #374)
            const retryTimes = (await Promise.all([getNextPushRetryAt(), getNextImageRetryAt()])).filter((t) => t !== undefined);
            result.nextRetryAt = retryTimes.length > 0 ? Math.min(...retryTimes) : undefined;

            const succeeded = result.pulled.folders + result.pulled.notes + result.pushed.folders + result.pushed.notes + uploaded + savedSearches;
            if (didSyncFail({ succeeded, outages: this.#outages })) {
                result.failed = true;
                result.errors.push(`Every change this sync tried failed (${this.#outages})`);
            }

            this.#status = 'idle';
        } catch (error) {
            this.#status = 'error';
            result.failed = didSyncFail({ error, succeeded: 0, outages: 0 });
            result.errors.push(error instanceof Error ? error.message : 'Unknown sync error');
            console.error('[SyncService] Sync failed:', error);
        }

        return result;
    }

    async pullChanges(onProgress?: (progress: SyncProgress) => void): Promise<{ folders: number; notes: number }> {
        return pull.pullChanges(this.#ctx, this, onProgress);
    }

    /**
     * Log a sync error with the server's reason (#874) and record it for tracking.
     * A permanent push or upload error stops automatic retries; a failed pull keeps
     * its own attempt limit. Returns what the error says.
     */
    private async logSyncError(entityId: string, entityType: SyncErrorEntity, operation: 'push' | 'pull' | 'upload', error: unknown): Promise<SyncErrorInfo> {
        const info = describeSyncError(error);
        const permanent = info.permanent && operation !== 'pull';
        if (isOutageError(error)) this.#outages++;
        console.error(
            `[SyncService] ${operation} of ${entityType} ${entityId} failed${info.code ? ` (${info.code})` : ''}: ${info.message}${permanent ? '; not retrying' : ''}`,
        );
        if (!entityId) {
            console.error('[SyncService] logSyncError called with an empty entityId; not writing a sync_errors row');
            return info;
        }
        await recordSyncError(entityId, entityType, operation, info.message, { code: info.code, permanent });
        return info;
    }

    async pushChanges(onProgress?: (progress: SyncProgress) => void): Promise<{ folders: number; notes: number }> {
        return push.pushChanges(this.#ctx, this, onProgress);
    }

    async handleRemoteFolder(remoteFile: HomebaseFile<string>): Promise<void> {
        return pull.handleRemoteFolder(this.#ctx, remoteFile);
    }

    async handleDeletedFolder(deleted: pull.DeletedFileRef): Promise<void> {
        return pull.handleDeletedFolder(deleted);
    }

    async handleInvitation(remoteFile: HomebaseFile<string>): Promise<void> {
        return peer.handleInvitation(this.#ctx, remoteFile);
    }

    async handleDeletedInvitation(deleted: pull.DeletedFileRef): Promise<void> {
        return peer.handleDeletedInvitation(deleted, this.#ctx.hostIdentity);
    }

    /** Find the notes one owner shares with the host, and drop the ones it no longer does (#732, #745). */
    async pullOwnerNow(odinId: string): Promise<void> {
        if (!this.isOnline()) return;
        return sharedPull.pullOwnerNow(this.#ctx, this.#dotYouClient, odinId);
    }

    /** Check the host's notes from one owner and drop the ones it stopped sharing (an unshare push, #1494). */
    async revalidateOwner(odinId: string): Promise<void> {
        if (!this.isOnline()) return;
        return sharedPull.revalidateOwner(this.#ctx, odinId);
    }

    /**
     * This device just rewrote the note's header (a revoke): a pull or websocket
     * notification already holding a header last updated at or before `updated`
     * must not write that stale sharing state over the local change (#689).
     */
    supersedeNoteHeaders(docId: string, updated: number): void {
        this.#ctx.supersededNoteHeaders.set(docId, updated);
    }

    /** A note's file on the server, on whichever drive it is (#1540). */
    async findRemoteNote(docId: string) {
        return pull.findRemoteNote(this.#ctx, docId, await getSyncRecord(docId));
    }

    /** `zk`: the file is on the zero-knowledge drive (#1540). */
    async handleRemoteNote(remoteFile: HomebaseFile<unknown>, zk = false): Promise<void> {
        return pull.handleRemoteNote(this.#ctx, remoteFile, zk);
    }

    async handleDeletedNote(deleted: pull.DeletedFileRef, zk = false): Promise<void> {
        return pull.handleDeletedNote(this.#ctx, deleted, zk);
    }

    /** Move the identity's older notes to the zero-knowledge drive (#1541); joins a move already running. */
    moveNotesToZk(): Promise<void> {
        return zkMove.moveNotesToZk(this.#ctx, this);
    }

    async mergeYjsDocuments(docId: string, remoteBlob: Uint8Array): Promise<Uint8Array> {
        return merge.mergeYjsDocuments(docId, remoteBlob);
    }

    async pushFolder(record: SyncRecord): Promise<void> {
        return push.pushFolder(this.#ctx, record);
    }

    async pushNote(record: SyncRecord): Promise<void> {
        return push.pushNote(this.#ctx, record);
    }

    async processPendingImageUploads(): Promise<number> {
        return images.processPendingImageUploads(this.#ctx, {
            updateImageReference: (...args) => this.updateImageReference(...args),
        });
    }

    private async updateImageReference(
        docId: string,
        pendingId: string,
        fileId: string,
        payloadKey: string
    ): Promise<boolean> {
        return images.updateImageReference(docId, pendingId, fileId, payloadKey);
    }

    /**
     * Sync a single note immediately (for debounced saves).
     */
    async syncNote(docId: string): Promise<void> {
        // Flush the active editor's in-memory Yjs updates to the DB (acknowledged,
        // not blind-timed) so pushNote reads the latest content and records a hash
        // that matches what is actually uploaded.
        await documentBroadcast.requestFlushAndWait(docId);
        const record = await getSyncRecord(docId);
        if (record) {
            await this.pushNote(record);
            await resolveSyncErrorsForEntity(docId);
        }
    }

    /**
     * Sync a single folder immediately.
     */
    async syncFolder(folderId: string): Promise<void> {
        const record = await getSyncRecord(folderId);
        if (record) {
            await this.pushFolder(record);
            await resolveSyncErrorsForEntity(folderId);
        }
    }

    /**
     * Delete a note from Homebase remotely using the stored remoteFileId.
     * This should be called before deleting the local sync record.
     */
    async deleteNoteRemote(docId: string): Promise<void> {
        const record = await getSyncRecord(docId);
        try {
            if (record?.remoteFileId) {
                await this.getNoteProvider(onZkDrive(record)).deleteNote(record.remoteFileId, docId);
                console.log(`[SyncService] Deleted remote note: ${docId}`);
            }
            await deleteSyncRecord(docId);
            await resolveSyncErrorsForEntity(docId);
        } catch (error) {
            console.error(`[SyncService] Failed to delete remote note ${docId}:`, error);
            // Don't throw - local delete should still proceed. Keep the sync record as
            // 'pending_delete' so pushChanges retries the remote delete (#265).
            await markPendingDelete(docId);
            await this.logSyncError(docId, 'note', 'push', error);
        }
    }

    /**
     * Soft-delete / restore a note remotely by setting its Homebase archivalStatus
     * (0 = active, 2 = trashed). Throws on failure so the caller can roll back —
     * unlike a hard delete, a half-applied trash would resurface on the next pull.
     */
    async setNoteArchivalStatusRemote(docId: string, status: number): Promise<void> {
        const record = await getSyncRecord(docId);
        if (!record?.remoteFileId) return;
        const { versionTag } = await this.getNoteProvider(onZkDrive(record)).setNoteArchivalStatus(docId, status, record.remoteFileId);
        // Keep the cached versionTag fresh so later edits/deletes don't conflict.
        await upsertSyncRecord({ ...record, versionTag });
    }

    /**
     * Delete a folder from Homebase remotely using the stored remoteFileId.
     * This should be called before deleting the local sync record.
     */
    async deleteFolderRemote(folderId: string): Promise<void> {
        const record = await getSyncRecord(folderId);
        try {
            // Its private notes are on the zero-knowledge drive (#1540)
            await this.#ctx.folderProvider.deleteFolder(record?.remoteFileId, folderId, isZkEnabled() ? [JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE] : undefined);
            console.log(`[SyncService] Deleted remote folder: ${folderId}`);
            await deleteSyncRecord(folderId);
            await resolveSyncErrorsForEntity(folderId);
        } catch (error) {
            console.error(`[SyncService] Failed to delete remote folder ${folderId}:`, error);
            // Don't throw - local delete should still proceed. Keep the sync record as
            // 'pending_delete' so pushChanges retries the remote delete (#258).
            await upsertSyncRecord({
                localId: folderId,
                entityType: 'folder',
                remoteFileId: record?.remoteFileId,
                syncStatus: 'pending_delete',
            });
            await this.logSyncError(folderId, 'folder', 'push', error);
        }
    }
}

import type { HomebaseFile } from '@homebase-id/js-lib/core';
import {
    upsertSearchIndex,
    deleteSearchIndexEntry,
    getDocumentUpdates,
    saveDocumentUpdate,
    deleteDocumentUpdates,
    replaceDocumentUpdates,
    getSyncRecord,
    upsertSyncRecord,
    deleteSyncRecord,
    getSharedNoteIds,
    getAppState,
    saveAppState,
    markOnZkDrive,
} from '@/lib/db';
import { isZkEnabled } from '../zk';
import { computeContentHash } from '@/lib/utils/hash';
import { serializeKeyHeader } from '@/lib/utils';
import { extractPreviewTextFromYjs } from '@/lib/yjs-utils';
import { COLLABORATIVE_FOLDER_ID } from '../config';
import { httpStatus } from '../httpStatus';
import type { CollaborationInviteContent, DocumentMetadata } from '@/types';
import { stringGuidsEqual, toGuidId } from '@homebase-id/js-lib/helpers';
import { documentBroadcast } from '@/lib/broadcast';
import { notesProviderOf, type SyncContext } from './context';
import { mergeYjsDocuments } from './merge';
import type { DeletedFileRef } from './pull';
import { e2eSwitches } from '@/lib/e2e/switches';

export type EnsureNoteContentStatus =
    | 'local' | 'fetched' | 'offline' | 'forbidden' | 'notfound' | 'empty' | 'error';

export interface EnsureNoteContentResult {
    status: EnsureNoteContentStatus;
}

/** Map a peer-fetch error to a typed status. No HTTP response → offline. */
export function classifyPeerFetchError(err: unknown): Extract<
    EnsureNoteContentStatus, 'forbidden' | 'notfound' | 'offline' | 'error'
> {
    const status = httpStatus(err);
    if (status === 403) return 'forbidden';
    if (status === 404) return 'notfound';
    if (status === undefined) return 'offline';
    return 'error';
}

// A fresh empty Yjs doc encodes to 2 bytes ([0, 0]). A note bootstrapped before
// the author's body had synced is a single such update, so any larger total has
// real content. (revalidatePeerNote covers the rarer "accumulated-then-emptied"
// case, so a cheap byte-sum is enough here — no need to build a Y.Doc.)
const EMPTY_YDOC_BYTES = 2;

function totalUpdateBytes(updates: Uint8Array[]): number {
    let total = 0;
    for (const update of updates) total += update.byteLength;
    return total;
}

/**
 * Local-first content load for a peer note. Returns immediately if local
 * content exists; otherwise fetches the note over peer, stores it, and
 * broadcasts so an open editor reloads.
 */
export async function ensurePeerNoteContent(
    ctx: SyncContext,
    docId: string,
    authorOdinId: string | undefined,
): Promise<EnsureNoteContentResult> {
    if (!authorOdinId || authorOdinId === ctx.hostIdentity) {
        return { status: 'local' };
    }
    const localUpdates = await getDocumentUpdates(docId);
    // Treat an empty local doc (e.g. a note bootstrapped before the author's
    // body had synced) as a miss, so we re-fetch the real content.
    if (localUpdates.length > 0 && totalUpdateBytes(localUpdates) > EMPTY_YDOC_BYTES) {
        return { status: 'local' };
    }
    return fetchAndStorePeerNote(ctx, docId, authorOdinId);
}

async function fetchAndStorePeerNote(
    ctx: SyncContext,
    docId: string,
    authorOdinId: string,
): Promise<EnsureNoteContentResult> {
    // A note shared through Private Share is on the owner's zero-knowledge drive (#1542)
    const notesProvider = notesProviderOf(ctx, !!(await getSyncRecord(docId))?.zkDrive);
    let peerNote;
    try {
        peerNote = await notesProvider.getNote(docId, authorOdinId, { decrypt: true });
    } catch (err) {
        return { status: classifyPeerFetchError(err) };
    }
    if (!peerNote || !peerNote.fileId) {
        return { status: 'notfound' };
    }

    let blob: Uint8Array | null;
    try {
        blob = await notesProvider.getNotePayload(
            peerNote.fileId, authorOdinId, peerNote.fileMetadata.updated,
        );
    } catch (err) {
        return { status: classifyPeerFetchError(err) };
    }
    if (!blob) {
        return { status: 'empty' };
    }

    await Promise.all([
        saveDocumentUpdate(docId, blob),
        upsertSyncRecord({
            localId: docId,
            entityType: 'note',
            remoteFileId: peerNote.fileId,
            versionTag: peerNote.fileMetadata.versionTag,
            lastSyncedAt: new Date().toISOString(),
            syncStatus: 'synced',
            encryptedKeyHeader: serializeKeyHeader(peerNote.sharedSecretEncryptedKeyHeader),
            authorOdinId,
            globalTransitId: peerNote.fileMetadata.globalTransitId || undefined,
        }),
    ]);
    documentBroadcast.notifyDocumentUpdated(docId);
    return { status: 'fetched' };
}

/**
 * Background freshness check for a peer note. The author's edits are not pushed
 * to us (that needs a live peer subscription), so on open we re-fetch the
 * author's current note and CRDT-merge it when it's newer than our copy. Safe
 * to call on every open — a no-op when the versionTag is unchanged.
 */
export async function revalidatePeerNote(
    ctx: SyncContext,
    docId: string,
    authorOdinId: string | undefined,
): Promise<'skipped' | 'unchanged' | 'updated' | 'removed'> {
    if (!authorOdinId || authorOdinId === ctx.hostIdentity) return 'skipped';

    const record = await getSyncRecord(docId);
    let notesProvider = notesProviderOf(ctx, !!record?.zkDrive);
    let header;
    try {
        header = await notesProvider.getNote(docId, authorOdinId, { decrypt: false });
    } catch (err) {
        // The owner answered 403/404: the share is revoked. Anything else (offline, 5xx) keeps the copy.
        const status = classifyPeerFetchError(err);
        if (status !== 'forbidden' && status !== 'notfound') return 'skipped';
    }
    // Gone from the journal drive: the owner may have moved it to their zero-knowledge drive and
    // shared it there (#1541, #1542). The note then follows it; the record takes the new file below.
    if (!header && !record?.zkDrive && isZkEnabled()) {
        header = await ctx.zkNotesProvider.getNote(docId, authorOdinId, { decrypt: false }).catch(() => null);
        if (header) {
            notesProvider = ctx.zkNotesProvider;
            await markOnZkDrive(docId);
        }
    }
    // No header (a 403 or 404): the owner no longer has the note shared with us
    if (!header) {
        await removeLocalPeerNote(docId);
        return 'removed';
    }
    if (!header.fileId) return 'skipped';

    if (record?.versionTag && stringGuidsEqual(header.fileMetadata.versionTag, record.versionTag)) {
        return 'unchanged';
    }

    let remoteBlob: Uint8Array | null;
    try {
        remoteBlob = await notesProvider.getNotePayload(
            header.fileId, authorOdinId, header.fileMetadata.updated,
        );
    } catch {
        return 'skipped';
    }
    if (!remoteBlob) return 'skipped';

    const mergedBlob = await mergeYjsDocuments(docId, remoteBlob);
    await replaceDocumentUpdates(docId, mergedBlob);
    await upsertSyncRecord({
        localId: docId,
        entityType: 'note',
        remoteFileId: header.fileId,
        versionTag: header.fileMetadata.versionTag,
        lastSyncedAt: new Date().toISOString(),
        syncStatus: 'synced',
        encryptedKeyHeader: serializeKeyHeader(header.sharedSecretEncryptedKeyHeader),
        authorOdinId,
        globalTransitId: header.fileMetadata.globalTransitId || undefined,
    });
    documentBroadcast.notifyDocumentUpdated(docId);
    return 'updated';
}

export async function handleInvitation(ctx: SyncContext, remoteFile: HomebaseFile<string>): Promise<void> {
    if (e2eSwitches.ignoreInvites) return;
    const content = await ctx.notesProvider.dsrToContent<CollaborationInviteContent>(remoteFile, true);
    if (!content || !content.noteUniqueId) {
        console.error('[SyncService] Invalid invitation file', remoteFile.fileId);
        return;
    }

    // The invite is also stored on the owner's drive: it is not an incoming share
    if (content.authorOdinId === ctx.hostIdentity) return;

    // The invite content is written by the sender: trust only the server-recorded sender
    const senderOdinId = remoteFile.fileMetadata?.senderOdinId;
    if (!senderOdinId) return;
    if (senderOdinId !== content.authorOdinId) {
        console.warn(`[SyncService] Ignoring invitation ${remoteFile.fileId}: sender ${senderOdinId} does not match claimed author ${content.authorOdinId}`);
        return;
    }

    await bootstrapCollaborativeNote(
        ctx,
        content.noteUniqueId,
        senderOdinId,
        content.noteTitle,
        content.notePreview,
        content.sharedAt,
    );
}

/**
 * Import a note shared with the host, from its invite or from the shared pull (#732).
 * A note already synced here is left to the peer-note update path, so the second
 * of the two to arrive does nothing. `zk`: shared through Private Share, from the
 * owner's zero-knowledge drive (#1542).
 */
export async function bootstrapCollaborativeNote(
    ctx: SyncContext,
    noteUniqueId: string,
    authorOdinId: string,
    inviteTitle: string,
    invitePreview: string,
    sharedAt: string,
    zk = false,
): Promise<void> {
    if (await getSyncRecord(noteUniqueId)) return;

    const notesProvider = notesProviderOf(ctx, zk);
    let peerNote;
    try {
        // A Private Share note's content opens over peer in dsrToContent below, from the header as sent
        peerNote = await notesProvider.getNote(noteUniqueId, authorOdinId, { decrypt: !zk });
    } catch (err) {
        console.error(`[SyncService] bootstrapCollaborativeNote peer fetch failed for ${noteUniqueId}:`, err);
        // The owner answered 403/404: the share is revoked, so a leftover invite must not bring the note back
        const status = classifyPeerFetchError(err);
        if (status === 'forbidden' || status === 'notfound') return;
    }
    // A successful call with no header is a 404: the share is revoked
    if (peerNote === null) return;
    if (!peerNote || !peerNote.fileId) {
        console.warn(`[SyncService] Could not fetch peer note ${noteUniqueId} from ${authorOdinId} — author may be offline`);
        if (await isDismissedPeerNote(noteUniqueId, null)) return;
        await upsertSearchIndex({
            docId: noteUniqueId,
            title: inviteTitle,
            plainTextContent: invitePreview,
            metadata: {
                title: inviteTitle,
                folderId: COLLABORATIVE_FOLDER_ID,
                tags: [],
                timestamps: { created: sharedAt, modified: sharedAt },
                excludeFromAI: true,
                isCollaborative: true,
                authorOdinId,
            },
        });
        return;
    }

    const lastModified = peerNote.fileMetadata.updated;
    const [content, remoteBlob] = await Promise.all([
        notesProvider.dsrToContent(peerNote, true, authorOdinId),
        notesProvider.getNotePayload(peerNote.fileId, authorOdinId, lastModified),
    ]);
    if (await isDismissedPeerNote(noteUniqueId, content ?? null)) return;
    const noteTitle = content?.title || inviteTitle || 'Untitled';

    const [, plainTextContent] = await Promise.all([
        remoteBlob ? saveDocumentUpdate(noteUniqueId, remoteBlob) : Promise.resolve(),
        remoteBlob
            ? extractPreviewTextFromYjs(noteUniqueId, remoteBlob)
            : Promise.resolve(invitePreview),
    ]);

    const remoteTimestamp = new Date(
        peerNote.fileMetadata.appData.userDate || Date.now()
    ).toISOString();
    const updatedAt = new Date(peerNote.fileMetadata.updated).toISOString();

    const metadata = {
        title: noteTitle,
        folderId: COLLABORATIVE_FOLDER_ID,
        tags: content?.tags || [],
        timestamps: { created: remoteTimestamp, modified: updatedAt },
        excludeFromAI: content?.excludeFromAI ?? true,
        isPinned: content?.isPinned,
        shareDescription: content?.shareDescription,
        shareIndexable: content?.shareIndexable,
        shareUnlisted: content?.shareUnlisted,
        feedPostId: content?.feedPostId,
        feedSummary: content?.feedSummary,
        isCollaborative: true,
        circleIds: content?.circleIds,
        odinIds: content?.odinIds,
        editorOdinIds: content?.editorOdinIds,
        recipients: content?.recipients,
        viewerCircleIds: content?.viewerCircleIds,
        viewerRecipients: content?.viewerRecipients,
        lastEditedBy: content?.lastEditedBy,
        authorOdinId,
    };

    const contentHash = remoteBlob ? await computeContentHash(metadata, remoteBlob) : undefined;

    await Promise.all([
        upsertSearchIndex({
            docId: noteUniqueId,
            title: noteTitle,
            plainTextContent,
            metadata,
        }),
        upsertSyncRecord({
            localId: noteUniqueId,
            entityType: 'note',
            remoteFileId: peerNote.fileId,
            versionTag: peerNote.fileMetadata.versionTag,
            lastSyncedAt: new Date().toISOString(),
            syncStatus: 'synced',
            encryptedKeyHeader: serializeKeyHeader(peerNote.sharedSecretEncryptedKeyHeader),
            contentHash,
            authorOdinId,
            globalTransitId: peerNote.fileMetadata.globalTransitId || undefined,
            zkDrive: zk,
        }),
    ]);
}

/** Remove the local copy of a note shared with the host: search index, document updates and sync record. */
export async function removeLocalPeerNote(noteId: string): Promise<void> {
    // async-parallel: independent DB operations
    await Promise.all([
        deleteSearchIndexEntry(noteId),
        deleteDocumentUpdates(noteId),
        deleteSyncRecord(noteId),
    ]);
}

export const DISMISSED_PEER_NOTES_KEY = 'dismissedPeerNotes';

type Sharing = Pick<DocumentMetadata, 'circleIds' | 'odinIds' | 'editorOdinIds' | 'recipients' | 'viewerCircleIds' | 'viewerRecipients'>;

/** A note the receiver removed from their list (#682): its owner and who it was shared with then. */
interface DismissedNote {
    owner: string;
    sharing: string;
}

const sharingKey = (s: Sharing) =>
    // Named editors only when there are any, so a note dismissed before #1656 stays dismissed
    JSON.stringify([s.circleIds, s.odinIds, s.recipients, s.viewerCircleIds, s.viewerRecipients, ...(s.editorOdinIds?.length ? [s.editorOdinIds] : [])]
        .map((ids) => [...(ids ?? [])].sort()));

async function loadDismissed(): Promise<Record<string, DismissedNote>> {
    return (await getAppState<Record<string, DismissedNote>>(DISMISSED_PEER_NOTES_KEY)) ?? {};
}

/**
 * The receiver removes a note shared with them from this device only (#682): the local
 * copy goes, and the invite and the shared pull leave it out until its owner changes who
 * it is shared with or shares it again.
 */
export async function dismissPeerNote(noteId: string, owner: string, sharing: Sharing): Promise<void> {
    const dismissed = await loadDismissed();
    dismissed[noteId] = { owner, sharing: sharingKey(sharing) };
    await saveAppState(DISMISSED_PEER_NOTES_KEY, dismissed);
    await removeLocalPeerNote(noteId);
}

/**
 * True when the receiver removed the note and its sharing is unchanged (`null`: not known).
 * Changed sharing forgets the removal, so the note comes back.
 */
export async function isDismissedPeerNote(noteId: string, sharing: Sharing | null): Promise<boolean> {
    const dismissed = await loadDismissed();
    const entry = dismissed[noteId];
    if (!entry) return false;
    if (!sharing || entry.sharing === sharingKey(sharing)) return true;
    delete dismissed[noteId];
    await saveAppState(DISMISSED_PEER_NOTES_KEY, dismissed);
    return false;
}

/** Forgets the removed notes `owner` no longer shares with the host, so sharing one again brings it back. */
export async function forgetUnsharedDismissals(owner: string, shared: ReadonlySet<string>): Promise<void> {
    const dismissed = await loadDismissed();
    const unshared = Object.keys(dismissed).filter((id) => dismissed[id].owner === owner && !shared.has(id));
    if (unshared.length === 0) return;
    for (const id of unshared) delete dismissed[id];
    await saveAppState(DISMISSED_PEER_NOTES_KEY, dismissed);
}

/**
 * The deleted invite file only carries its own id, `toGuidId('collab-invite-' + noteId)`.
 * Match it against the ids of the notes shared with the host to find the note it named.
 */
export async function handleDeletedInvitation(deleted: DeletedFileRef, hostIdentity: string): Promise<void> {
    const inviteId = deleted.fileMetadata.appData.uniqueId;
    if (!inviteId) return;

    for (const noteId of await getSharedNoteIds(hostIdentity)) {
        if (stringGuidsEqual(toGuidId(`collab-invite-${noteId}`), inviteId)) {
            await removeLocalPeerNote(noteId);
        }
    }
}

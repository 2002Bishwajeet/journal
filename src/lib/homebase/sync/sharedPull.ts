import { getDrivePublicKey, type DotYouClient, type HomebaseFile } from '@homebase-id/js-lib/core';
import { queryBatchOverPeer } from '@homebase-id/js-lib/peer';
import { getSharedNoteIdsFrom, getSyncRecord } from '@/lib/db';
import type { NoteFileContent } from '@/types';
import { JOURNAL_APP_SLUG, JOURNAL_DRIVE, JOURNAL_FILE_TYPE, JOURNAL_PRIVATE_DRIVE, JOURNAL_PRIVATE_DRIVE_SLUG } from '../config';
import { isZkEnabled, zkDriveReady } from '../zk';
import { notesProviderOf, type SyncContext } from './context';
import {
    bootstrapCollaborativeNote,
    classifyPeerFetchError,
    forgetUnsharedDismissals,
    removeLocalPeerNote,
    revalidatePeerNote,
} from './peerNotes';

/**
 * "Shared with me" from the owners' side (#732): one owner's Journal drive is queried
 * over peer, and its server returns only the notes whose ACL admits the host. Nothing
 * polls (#1494): an owner is pulled only for a reason, a share push or invite from them,
 * a share link to their note, or Refresh for an owner the host already has notes from.
 * When both have private notes, the owner's zero-knowledge drive is queried too: there a
 * note is shared through Private Share, with circles whose keys are sealed to the host (#1542).
 */

const PAGE_SIZE = 100;

// Two pulls of one owner would import the same notes twice, so they run one after another.
let queue: Promise<unknown> = Promise.resolve();
function serialize(run: () => Promise<void>): Promise<void> {
    const next = queue.then(run);
    queue = next.catch(() => undefined);
    return next;
}

/**
 * Pull from one owner: imports the notes it shares with the host and drops the local
 * ones it no longer returns (revoke). Rejects when the owner did not answer, so the
 * caller can keep the push unread.
 */
export function pullOwnerNow(ctx: SyncContext, client: DotYouClient, owner: string): Promise<void> {
    return serialize(async () => {
        let shared: Map<string, SharedFile>;
        try {
            const zk = await sharesPrivately(client, owner);
            const journal = queryShared(ctx, client, owner, false);
            shared = new Map([
                // Shared only through Private Share, the host may have no access to the journal drive
                ...(await (zk ? journal.catch(noneIfForbidden) : journal)),
                ...(zk ? await queryShared(ctx, client, owner, true).catch(noneIfForbidden) : []),
            ]);
        } catch (error) {
            console.warn(`[sharedPull] ${owner} did not answer:`, error);
            // Refused: the owner took the host off every share, and with it the drive access
            // (#897). Check each of their notes here on its own, which drops the unshared ones.
            if (classifyPeerFetchError(error) === 'forbidden') {
                try {
                    await revalidateNotesFrom(ctx, owner);
                    await forgetUnsharedDismissals(owner, new Set());
                } catch (err) {
                    console.warn(`[sharedPull] Could not check the notes from ${owner}:`, err);
                }
            }
            throw new Error(`${owner} did not answer`, { cause: error });
        }
        for (const [uniqueId, { title, updated, zk }] of shared) {
            // Moved to the owner's zero-knowledge drive (#1541): the copy here follows it there
            if (zk && (await getSyncRecord(uniqueId))?.zkDrive === false) await revalidatePeerNote(ctx, uniqueId, owner);
            else await bootstrapCollaborativeNote(ctx, uniqueId, owner, title, '', new Date(updated).toISOString(), zk);
        }
        for (const docId of await getSharedNoteIdsFrom(owner)) {
            if (!shared.has(docId)) await removeLocalPeerNote(docId);
        }
        await forgetUnsharedDismissals(owner, new Set(shared.keys()));
    });
}

/**
 * The owner stopped sharing a note with the host (an unshare push, #1494): checks each of
 * their notes here against the owner, which drops the ones the host can no longer read.
 */
export function revalidateOwner(ctx: SyncContext, owner: string): Promise<void> {
    return serialize(() => revalidateNotesFrom(ctx, owner));
}

async function revalidateNotesFrom(ctx: SyncContext, owner: string): Promise<void> {
    for (const docId of await getSharedNoteIdsFrom(owner)) await revalidatePeerNote(ctx, docId, owner);
}

type SharedFile = { title: string; updated: number; zk: boolean };

/**
 * Both have private notes (#1542): this device can open the host's zero-knowledge drive, and the
 * owner has one of Journal's (its public key's sharing model; 404 without one). An owner who
 * hasn't opted in shares the old way only.
 */
async function sharesPrivately(client: DotYouClient, owner: string): Promise<boolean> {
    if (!isZkEnabled() || !(await zkDriveReady())) return false;
    try {
        const { sharingModel } = await getDrivePublicKey(client, owner, JOURNAL_APP_SLUG, JOURNAL_PRIVATE_DRIVE_SLUG);
        return sharingModel === 'selectiveShare';
    } catch (error) {
        if (classifyPeerFetchError(error) === 'notfound') return false;
        throw error;
    }
}

/** Refused: the host has no access to the drive, so nothing on it is shared with them. */
function noneIfForbidden(error: unknown): Map<string, SharedFile> {
    if (classifyPeerFetchError(error) === 'forbidden') return new Map();
    throw error;
}

/** Every note `owner` shares with the host on the journal drive, or with `zk` their zero-knowledge drive, by uniqueId. */
async function queryShared(ctx: SyncContext, client: DotYouClient, owner: string, zk: boolean): Promise<Map<string, SharedFile>> {
    const shared = new Map<string, SharedFile>();
    let cursor: string | undefined;
    for (;;) {
        // js-lib 0.0.7-alpha.97 dropped the peer modified query (V2 has no route for it): a batch
        // query returns the active files only, which is all this counts.
        const page = await queryBatchOverPeer(
            client,
            owner,
            { targetDrive: zk ? JOURNAL_PRIVATE_DRIVE : JOURNAL_DRIVE, fileType: [JOURNAL_FILE_TYPE] },
            { maxRecords: PAGE_SIZE, includeMetadataHeader: true, cursorState: cursor },
        );
        for (const file of page.searchResults) {
            const uniqueId = file.fileMetadata.appData.uniqueId;
            const content = await sharedContent(ctx, file, owner, zk);
            if (uniqueId && content) shared.set(uniqueId, { title: content.title, updated: file.fileMetadata.updated, zk });
        }
        const next = page.cursorState || cursor;
        if (page.searchResults.length < PAGE_SIZE || next === cursor) return shared;
        cursor = next;
    }
}

/**
 * The note's content when it is shared with the host: encrypted, collaborative, and
 * shared with a circle or naming the host as an editor or a viewer (#897). Public notes
 * and the rest are ignored.
 */
async function sharedContent(ctx: SyncContext, file: HomebaseFile, owner: string, zk: boolean): Promise<NoteFileContent | null> {
    if (!file.fileMetadata.isEncrypted) return null;
    // Share-circle members can write to the owner's drive (#730): only the owner's own notes count
    const sender = file.fileMetadata.senderOdinId;
    if (sender && sender !== owner) return null;
    const content = await notesProviderOf(ctx, zk).dsrToContent<NoteFileContent>(file, true, owner);
    if (content?.isCollaborative !== true) return null;
    const forHost = content.recipients?.includes(ctx.hostIdentity)
        || content.odinIds?.includes(ctx.hostIdentity)
        || content.viewerRecipients?.includes(ctx.hostIdentity)
        || (content.circleIds?.length ?? 0) > 0
        || (content.viewerCircleIds?.length ?? 0) > 0;
    return forHost ? content : null;
}

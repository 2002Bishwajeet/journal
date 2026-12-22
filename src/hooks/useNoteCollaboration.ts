import { toast } from 'sonner';
import { fetchMembersOfCircle } from '@homebase-id/js-lib/network';
import { useDotYouClientContext } from '@/components/auth';
import { useSyncService } from '@/hooks/useSyncService';
import { useNotes } from '@/hooks/useNotes';
import { NotesDriveProvider } from '@/lib/homebase/NotesDriveProvider';
import { notesProviderFor, onZkDrive, personEditorRefusal } from '@/lib/homebase/noteDrive';
import { ShareCircleProvider, type EnrollResult } from '@/lib/homebase/ShareCircleProvider';
import { SharePushProvider } from '@/lib/homebase/SharePushProvider';
import { JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE, ownerConsoleDriveUrl } from '@/lib/homebase/config';
import { getRecipientsOfOwnNotes, getSyncRecord } from '@/lib/db';
import { normalizeOdinId, sharedNoteFolderId } from '@/lib/homebase/shareTargets';
import { dismissPeerNote } from '@/lib/homebase/sync/peerNotes';
import { READ_ONLY_SHARE_NOTICE_KEY, readString, writeString } from '@/lib/storage';
import type { NoteListEntry } from '@/types';

export interface SelectedCircle {
    circleId: string;
    name: string;
}

/**
 * Who a note is shared with: circles whose members edit it, circles whose members only
 * view it (#682), people who edit it (a private note only, #1656) and people who only view it (#897).
 */
export interface ShareTargets {
    circles: SelectedCircle[];
    viewerCircles?: SelectedCircle[];
    editorOdinIds?: string[];
    odinIds: string[];
}

export interface ShareResult {
    shared: boolean;
    /**
     * Set once per identity on this device when recipients got Read only because the
     * Journal drive isn't Journal's: the owner console page where the owner can adopt it.
     */
    readOnlyDriveUrl?: string;
}

/** One toast per person the share circle refused; the share itself still saves (#730). */
function reportEnrollment(results: EnrollResult[]) {
    for (const { odinId, status } of results) {
        if (status === 'contactNotReviewed') {
            toast.error(`Review ${odinId} in Homebase (Connections) so they can open shared notes.`);
        } else if (status === 'notAConnectedIdentity') {
            toast.error(`${odinId} isn't connected to you, so they can't open shared notes.`);
        } else if (status === 'failed') {
            toast.error(`Couldn't give ${odinId} access to shared notes.`);
        }
    }
}

/**
 * Removes the people in `candidates` who no longer have any of the owner's notes shared
 * with them: editors (`recipients`) from the share circle, viewers (named, or through a
 * viewers' circle) from the viewers' circle (#897, #682). With `zk`, from the private
 * drive's circles instead (#1542).
 */
async function unenrollUnshared(
    shareCircle: ShareCircleProvider,
    ownerOdinId: string,
    candidates: string[],
    role: 'editors' | 'viewers' = 'editors',
    zk = false,
) {
    if (candidates.length === 0) return;
    try {
        const keys = role === 'viewers' ? (['odinIds', 'viewerRecipients'] as const) : (['recipients'] as const);
        const stillShared = new Set((await Promise.all(keys.map((key) => getRecipientsOfOwnNotes(ownerOdinId, key)))).flat());
        const unshared = candidates.filter((odinId) => odinId !== ownerOdinId && !stillShared.has(odinId));
        if (unshared.length === 0) return;
        if (zk) await shareCircle.unenrollPrivate(unshared, role);
        else await (role === 'viewers' ? shareCircle.unenrollViewers(unshared) : shareCircle.unenroll(unshared));
    } catch (err) {
        console.error('[ShareCircle] Could not remove people from the share circle:', err);
    }
}

/** {@link unenrollUnshared} for the editors and the viewers a note no longer names. */
async function unenrollDropped(
    shareCircle: ShareCircleProvider,
    ownerOdinId: string,
    { recipients = [], odinIds = [], viewerRecipients = [] }: Pick<NoteListEntry['metadata'], 'recipients' | 'odinIds' | 'viewerRecipients'>,
    zk: boolean,
    keep: { editors: string[]; viewers: string[] } = { editors: [], viewers: [] },
) {
    await unenrollUnshared(shareCircle, ownerOdinId, recipients.filter((r) => !keep.editors.includes(r)), 'editors', zk);
    await unenrollUnshared(shareCircle, ownerOdinId, [...odinIds, ...viewerRecipients].filter((v) => !keep.viewers.includes(v)), 'viewers', zk);
}

/**
 * Sharing a note with circles and people, changing who it is shared with, and revoking
 * it: the remote upload, the drive access through Journal's circles, the push and the
 * local metadata, with user-visible toasts.
 */
export function useNoteCollaboration() {
    const dotYouClient = useDotYouClientContext();
    const { syncService } = useSyncService();
    const {
        get: { data: notes = [] },
        updateNote: { mutateAsync: updateNoteMetadata },
        setNotePublic: { mutateAsync: setNotePublic },
    } = useNotes();

    /**
     * Shares the note with the circles and people (editors or viewers), or changes
     * who an existing share names. The note stays in its folder (#682).
     */
    const share = async (noteId: string, { circles, viewerCircles = [], ...targets }: ShareTargets): Promise<ShareResult> => {
        const namedEditors = [...new Set((targets.editorOdinIds ?? []).map(normalizeOdinId))];
        const odinIds = [...new Set(targets.odinIds.map(normalizeOdinId))].filter((o) => !namedEditors.includes(o));
        if (circles.length === 0 && viewerCircles.length === 0 && namedEditors.length === 0 && odinIds.length === 0) {
            toast.error('Choose at least one circle or person');
            return { shared: false };
        }

        if (!dotYouClient) {
            toast.error('Not authenticated');
            return { shared: false };
        }

        const editorOdinId = dotYouClient.getHostIdentity() || '';
        if ([...namedEditors, ...odinIds].includes(editorOdinId)) {
            toast.error("You can't share a note with yourself");
            return { shared: false };
        }

        try {
            // Resolve members now, not from the rows' queries: a row clicked before its
            // members loaded would otherwise invite nobody
            const circleIds = circles.map((c) => c.circleId);
            const viewerCircleIds = viewerCircles.map((c) => c.circleId);
            const allCircles = [...circles, ...viewerCircles];
            const memberLists = await Promise.all(
                allCircles.map((c) => fetchMembersOfCircle(dotYouClient, c.circleId)),
            );
            const empty = allCircles.find((_, i) => !memberLists[i]?.some((m) => m.domain));
            if (empty) {
                toast.error(`${empty.name} has no members`);
                return { shared: false };
            }
            const membersOf = (lists: typeof memberLists) =>
                [...new Set(lists.flatMap((l) => (l ?? []).map((m) => m.domain)))].filter(Boolean);
            const recipients = [...new Set([...membersOf(memberLists.slice(0, circles.length)), ...namedEditors])];
            // Someone in an editors' circle and in a viewers' circle edits
            const viewerRecipients = membersOf(memberLists.slice(circles.length))
                .filter((r) => r !== editorOdinId && !recipients.includes(r));

            const shareCircle = new ShareCircleProvider(dotYouClient);
            const editors = recipients.filter((r) => r !== editorOdinId);
            const viewers = [...new Set([...odinIds, ...viewerRecipients])];

            // Recipients get drive access through Journal's own circles before the push
            // sends them to the note: editors Read and Write, viewers Read only (#897).
            // A failure here doesn't stop the share (#730). On the zero-knowledge drive the
            // provider gives them the private drive's circles (#1542).
            let canEdit = true;
            const enrollRecipients = async () => {
                try {
                    if (editors.length > 0) {
                        ({ canEdit } = await shareCircle.ensureShareCircle());
                        reportEnrollment(await shareCircle.enroll(editors));
                    }
                    if (viewers.length > 0) reportEnrollment(await shareCircle.enrollViewers(viewers));
                } catch (err) {
                    console.error('[ShareCircle] Could not give recipients access:', err);
                    toast.error("Couldn't give the people you shared with access to the note.");
                }
            };

            // Ensure the note body is on the server BEFORE we send the invite, so
            // recipients bootstrap real content instead of an empty note.
            if (syncService) {
                await syncService.flushAndSyncNote(noteId);
            }

            const existingNote = notes.find((n) => n.docId === noteId);
            const previous = existingNote?.metadata;
            const folderId = sharedNoteFolderId(previous?.folderId);
            // [] says the last name was removed; left out, a pull keeps the names it had (#1664)
            const editorOdinIds = namedEditors.length > 0 ? namedEditors : previous?.editorOdinIds && [];

            // The note may have just been created by the flush above: pass its fileId,
            // since a fresh note's uniqueId lookup can 404 (#293)
            const record = await getSyncRecord(noteId);
            // A note on the zero-knowledge drive is shared through Private Share (#1542)
            const zk = onZkDrive(record, previous);
            const editorRefusal = namedEditors.length > 0 && personEditorRefusal(zk);
            if (editorRefusal) {
                toast.error(`${namedEditors.join(', ')} can't be an editor: ${editorRefusal}.`);
                return { shared: false };
            }
            const provider = new NotesDriveProvider(dotYouClient, zk ? JOURNAL_PRIVATE_DRIVE : JOURNAL_DRIVE);
            const { unsealed = [], failed = [] } = await provider.makeNoteCollaborative(
                noteId,
                { circleIds, odinIds, editorOdinIds, recipients, viewerCircleIds, viewerRecipients, folderId },
                editorOdinId,
                record?.remoteFileId,
                zk ? undefined : enrollRecipients,
            );
            if (unsealed.length > 0) {
                toast.error(`${unsealed.join(', ')} can open this note once they turn on private notes and you share it again.`);
            }
            if (failed.length > 0) toast.error(`Couldn't share the note with ${failed.join(', ')}.`);

            // Best-effort and never throws: the people just added get a share push (#745),
            // the people just removed an unshare push (#1494)
            await new SharePushProvider(dotYouClient).send(
                noteId,
                [...new Set([...recipients, ...viewers])],
                [...(previous?.recipients ?? []), ...(previous?.odinIds ?? []), ...(previous?.viewerRecipients ?? [])],
            );

            if (existingNote) {
                if (existingNote.metadata.isPublic) {
                    // makeNoteCollaborative re-uploaded the public note encrypted, which re-keys
                    // it: drop the public flag and the now-stale cached key header (#161)
                    await setNotePublic({ docId: noteId, isPublic: false });
                }
                await updateNoteMetadata({
                    docId: noteId,
                    metadata: {
                        ...existingNote.metadata,
                        // Without this the next push re-publishes the note unencrypted (#161)
                        isPublic: false,
                        folderId,
                        isCollaborative: true,
                        circleIds: circleIds.length > 0 ? circleIds : undefined,
                        odinIds: odinIds.length > 0 ? odinIds : undefined,
                        editorOdinIds,
                        recipients,
                        viewerCircleIds: viewerCircleIds.length > 0 ? viewerCircleIds : undefined,
                        viewerRecipients: viewerRecipients.length > 0 ? viewerRecipients : undefined,
                        lastEditedBy: editorOdinId,
                    },
                });
                await unenrollDropped(shareCircle, editorOdinId, existingNote.metadata, zk, { editors: recipients, viewers });
            } else {
                console.warn(
                    '[ShareNote] Note not found locally, remote ACL updated but local state may be stale',
                );
            }

            toast.success(existingNote?.metadata.isCollaborative ? 'Sharing updated' : 'Note shared');
            // The drive belongs to the owner console, so Journal's circle can grant Read only
            if (canEdit || readString(READ_ONLY_SHARE_NOTICE_KEY) === editorOdinId) return { shared: true };
            writeString(READ_ONLY_SHARE_NOTICE_KEY, editorOdinId);
            return {
                shared: true,
                readOnlyDriveUrl: ownerConsoleDriveUrl(dotYouClient.getRoot()),
            };
        } catch (err) {
            console.error('Failed to share the note:', err);
            toast.error('Failed to share the note');
            return { shared: false };
        }
    };

    /** Stops sharing the note with everyone. It stays in its folder (#682). */
    const revoke = async (note: NoteListEntry | null): Promise<boolean> => {
        if (!note || !dotYouClient) return false;
        try {
            const record = await getSyncRecord(note.docId);
            const provider = notesProviderFor(dotYouClient, record);
            const editorOdinId = dotYouClient.getHostIdentity() || '';
            const folderId = sharedNoteFolderId(note.metadata.folderId);
            const { previousUpdated } = await provider.revokeNoteCollaboration(
                note.docId,
                editorOdinId,
                note.metadata.recipients,
                folderId,
            );
            // A pull that fetched the note before the revoke (say, with a peer's last
            // edit) would otherwise put it back in the shared folder (#689)
            syncService?.supersedeNoteHeaders(note.docId, previousUpdated);
            // Everyone it was shared with gets an unshare push, so their app drops it (#1494)
            await new SharePushProvider(dotYouClient).send(note.docId, [], [
                ...(note.metadata.recipients ?? []),
                ...(note.metadata.odinIds ?? []),
                ...(note.metadata.viewerRecipients ?? []),
            ]);
            await updateNoteMetadata({
                docId: note.docId,
                metadata: {
                    ...note.metadata,
                    folderId,
                    isCollaborative: false,
                    circleIds: undefined,
                    odinIds: undefined,
                    editorOdinIds: note.metadata.editorOdinIds && [],
                    recipients: undefined,
                    viewerCircleIds: undefined,
                    viewerRecipients: undefined,
                    lastEditedBy: editorOdinId,
                },
            });
            await unenrollDropped(new ShareCircleProvider(dotYouClient), editorOdinId, note.metadata, onZkDrive(record));
            toast.success('Sharing stopped');
            return true;
        } catch (err) {
            console.error('Failed to stop sharing:', err);
            toast.error('Failed to stop sharing');
            return false;
        }
    };

    /**
     * A receiver drops a note shared with them from this device only (#678 decision 10):
     * its search entry, document updates and sync record. The owner's share is unchanged,
     * and the note stays out until the owner changes who it is shared with.
     */
    const removeFromMyList = async (note: NoteListEntry) => {
        try {
            await dismissPeerNote(note.docId, note.metadata.authorOdinId ?? '', note.metadata);
            toast.success('Removed from your list');
        } catch (err) {
            console.error('Failed to remove the shared note:', err);
            toast.error("Couldn't remove the note");
        }
    };

    return { share, revoke, removeFromMyList };
}

import { getAppState, getNotesToMoveToZk, getSyncRecord, saveAppState } from '@/lib/db';
import { tryJsonParse } from '@/lib/utils';
import type { NoteFileContent } from '@/types';
import type { SyncService } from '../SyncService';
import { MOVING_COPY_DATA_TYPE } from '../config';
import { isZkEnabled, zkDriveReady } from '../zk';
import type { SyncContext } from './context';
import { isOutageError } from './syncOutcome';

/** The app_state row of the move, which Settings shows (#1541). */
export const ZK_MOVE_KEY = 'zk_move';

type NoteRef = { id: string; title: string };

export interface ZkMoveProgress {
    /** Notes this device moved, over all its runs. */
    moved: number;
    /** `moved` plus the notes left when the last run started. */
    total: number;
    /** Notes the last run couldn't move; the next run tries them again. */
    failed: NoteRef[];
    /** Shared notes: they stay on the journal drive until Private Share (#1542). */
    notMoved: NoteRef[];
}

let running: Promise<void> | undefined;

/**
 * Move the identity's notes made before it opted in to private notes from the journal drive to
 * the zero-knowledge drive (#1541), on this device, one note at a time so a few hundred notes with
 * images never sit in memory together. Safe to stop anywhere: a note's record moves only once its
 * copy is read back and matches, and the next run picks up what's left. One run at a time here;
 * runs on two devices meet at the drive's uniqueIds (see copyNoteFrom).
 */
export function moveNotesToZk(ctx: SyncContext, svc: Pick<SyncService, 'handleRemoteNote'>): Promise<void> {
    return (running ??= run(ctx, svc).finally(() => {
        running = undefined;
    }));
}

async function run(ctx: SyncContext, svc: Pick<SyncService, 'handleRemoteNote'>): Promise<void> {
    if (!isZkEnabled() || !(await zkDriveReady())) return;
    const toMove: NoteRef[] = [];
    const notMoved: NoteRef[] = [];
    for (const { id, title, shared } of await getNotesToMoveToZk(ctx.hostIdentity)) (shared ? notMoved : toMove).push({ id, title });
    const before = await getAppState<ZkMoveProgress>(ZK_MOVE_KEY);
    const moved = before?.moved ?? 0;
    const progress: ZkMoveProgress = { moved, total: moved + toMove.length, failed: [], notMoved };
    // A write costs an IndexedDB flush: none when there is nothing to move and nothing new to show
    const idle = { moved: 0, total: 0, failed: [], notMoved: [] };
    if (!toMove.length && JSON.stringify(progress) === JSON.stringify(before ?? idle)) return;
    await saveAppState(ZK_MOVE_KEY, progress);

    for (const [i, { id, title }] of toMove.entries()) {
        try {
            const result = await moveNote(ctx, svc, id);
            if (result === 'moved') progress.moved++;
            else progress.total--;
            if (result === 'shared') progress.notMoved.push({ id, title });
        } catch (error) {
            console.error(`[zkMove] Could not move note ${id}:`, error);
            // Offline or signed out: the rest would fail the same way, so the next run takes them
            if (isOutageError(error)) return saveAppState(ZK_MOVE_KEY, progress);
            progress.failed.push({ id, title });
        }
        // Each write costs an IndexedDB flush: every tenth note, and the last
        if (i % 10 === 9 || i === toMove.length - 1) await saveAppState(ZK_MOVE_KEY, progress);
    }
}

/**
 * One note: copy it (copyNoteFrom reads the copy back and checks the note is unchanged), delete
 * the old file, then point the note here at the copy. Shared when the server says it is shared, so
 * it waits; skipped when it doesn't move after all: changed or deleted here meanwhile, public on the
 * server, or on neither drive.
 */
async function moveNote(ctx: SyncContext, svc: Pick<SyncService, 'handleRemoteNote'>, id: string): Promise<'moved' | 'skipped' | 'shared'> {
    // Edited or deleted here since the run started: a later run takes it once it is synced
    if ((await getSyncRecord(id))?.syncStatus !== 'synced') return 'skipped';
    const old = await ctx.notesProvider.getNote(id, undefined, { decrypt: true });
    if (old) {
        const raw: unknown = old.fileMetadata.appData.content;
        let readable = !!raw;
        const content = typeof raw === 'string' ? tryJsonParse<NoteFileContent>(raw, () => (readable = false)) : (raw as NoteFileContent);
        // Unreadable here: copying it would carry what can't be checked
        if (!readable) throw new Error(`Could not read note ${id}`);
        if (content.isCollaborative) return 'shared';
        if (content.isPublic) return 'skipped';
        const copyId = await ctx.zkNotesProvider.copyNoteFrom(ctx.notesProvider, old);
        // Deleted here while it was copied: the copy goes too, and the push deletes the old file
        const record = await getSyncRecord(id);
        if (!record || record.syncStatus === 'pending_delete') {
            await ctx.zkNotesProvider.deleteNote(copyId);
            return 'skipped';
        }
        await ctx.notesProvider.deleteNote(old.fileId);
    }
    // Moved here just now, by an earlier run that stopped after the delete, or by another device
    const copy = await ctx.zkNotesProvider.getNote(id, undefined, { decrypt: false });
    if (!copy) return 'skipped';
    // A copy that was never finished, of a note deleted since: nothing moves
    if (copy.fileMetadata.appData.dataType === MOVING_COPY_DATA_TYPE) {
        await ctx.zkNotesProvider.deleteNote(copy.fileId);
        return 'skipped';
    }
    await svc.handleRemoteNote(copy, true);
    return 'moved';
}

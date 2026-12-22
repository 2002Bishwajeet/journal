import type { FolderDriveProvider } from '../FolderDriveProvider';
import type { NotesDriveProvider } from '../NotesDriveProvider';
import type { InboxProcessor } from '../InboxProcessor';
import type { SyncErrorInfo } from './syncErrorInfo';
import type { SyncErrorEntity } from '@/types';

/** What the sync modules need from SyncService; built once in its constructor. */
export interface SyncContext {
    folderProvider: FolderDriveProvider;
    notesProvider: NotesDriveProvider;
    /** Notes on the zero-knowledge drive (#1540). */
    zkNotesProvider: NotesDriveProvider;
    inboxProcessor: InboxProcessor;
    hostIdentity: string;
    /**
     * Per note: remote headers last updated at or before this time predate a header
     * rewrite this device made (a revoke), so their metadata must not overwrite it (#689).
     */
    supersededNoteHeaders: Map<string, number>;
    /** Calls SyncService.logSyncError on the instance. */
    logSyncError: (
        entityId: string,
        entityType: SyncErrorEntity,
        operation: 'push' | 'pull' | 'upload',
        error: unknown,
    ) => Promise<SyncErrorInfo>;
}

/** The notes provider of the journal drive, or with `zk` of the zero-knowledge drive (#1540). */
export const notesProviderOf = (ctx: SyncContext, zk: boolean) => (zk ? ctx.zkNotesProvider : ctx.notesProvider);

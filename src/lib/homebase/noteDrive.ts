import type { DotYouClient, TargetDrive } from '@homebase-id/js-lib/core';
import { isZkFile } from '@/lib/db';
import type { DocumentMetadata, SyncRecord } from '@/types';
import { JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE } from './config';
import { isZkEnabled } from './zk';
import { NotesDriveProvider } from './NotesDriveProvider';

type NoteRecord = Pick<SyncRecord, 'zkDrive' | 'remoteFileId'> | null | undefined;

/**
 * Whether a note's file is on the zero-knowledge drive (#1540): a note stays on the drive it was
 * created on, and one not on the server yet is created there once the identity opted in to private
 * notes. Notes created before stay on the journal drive until they are moved (#1541), and so does a
 * note created already shared with people (its ACL names them; a note on the private drive is shared
 * through Private Share instead, #1542).
 */
export const onZkDrive = (
    record: NoteRecord,
    metadata?: Pick<DocumentMetadata, 'isCollaborative'>,
): boolean => !!record?.zkDrive || (!record?.remoteFileId && !metadata?.isCollaborative && isZkEnabled());

/** Why a person can't be an editor of a note: only one on the private drive can have person editors (#1656). */
export const personEditorRefusal = (onPrivateDrive: boolean): string | undefined => {
    if (onPrivateDrive) return undefined;
    return isZkEnabled() ? "this note hasn't moved to private notes yet" : 'turn on private notes first';
};

export const noteDrive = (record: NoteRecord): TargetDrive =>
    onZkDrive(record) ? JOURNAL_PRIVATE_DRIVE : JOURNAL_DRIVE;

/** The drive of one of this identity's note files, by its id, as an image src (`attachment://<fileId>/…`) names it. */
export const fileDrive = async (fileId: string): Promise<TargetDrive> =>
    isZkEnabled() && (await isZkFile(fileId)) ? JOURNAL_PRIVATE_DRIVE : JOURNAL_DRIVE;

/** The notes provider for a note's drive. */
export const notesProviderFor = (dotYouClient: DotYouClient, record: NoteRecord) =>
    new NotesDriveProvider(dotYouClient, noteDrive(record));

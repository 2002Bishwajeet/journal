/**
 * #1540: a pulled note from the zero-knowledge drive is recorded as on it, and the journal drive's
 * file of such a note (its public copy, same uniqueId) is never pulled over it.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestDatabase, closeTestDatabase, resetTestDatabase } from './testDb';
import { getSyncRecord, upsertSyncRecord } from '@/lib/db/queries';
import { fakeDotYouClient, fakeOnlineContext } from './fakes';

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
import { setTestDb } from './pgliteMock';

const { mockDsr, mockGetNotePayload, drives } = vi.hoisted(() => ({
    mockDsr: vi.fn(),
    mockGetNotePayload: vi.fn(),
    drives: [] as string[],
}));
vi.mock('@/lib/homebase/NotesDriveProvider', () => ({
    NotesDriveProvider: class NotesDriveProvider {
        #alias: string;
        constructor(_client: unknown, drive?: { alias: string }) {
            this.#alias = drive?.alias ?? 'journal';
        }
        dsrToContent = (...args: unknown[]) => {
            drives.push(this.#alias);
            return mockDsr(...args);
        };
        getNotePayload = mockGetNotePayload;
    },
}));
vi.mock('@/lib/homebase/FolderDriveProvider', () => ({
    FolderDriveProvider: class FolderDriveProvider { constructor() {} },
}));
vi.mock('@/lib/homebase/InboxProcessor', () => ({
    InboxProcessor: class InboxProcessor { constructor() {} },
}));

import { SyncService } from '@/lib/homebase/SyncService';
import { JOURNAL_PRIVATE_DRIVE, MAIN_FOLDER_ID } from '@/lib/homebase/config';

const NOTE_ID = '15401540-1540-4154-8154-000000000001';
const header = (fileId: string) =>
    ({ fileId, fileMetadata: { versionTag: `${fileId}-v1`, updated: 1, created: 1, appData: { uniqueId: NOTE_ID, groupId: MAIN_FOLDER_ID } } }) as never;
const sync = () => new SyncService(fakeDotYouClient(), fakeOnlineContext());

beforeAll(async () => {
    setTestDb(await createTestDatabase());
});
afterAll(async () => {
    await closeTestDatabase();
});
beforeEach(async () => {
    vi.clearAllMocks();
    drives.length = 0;
    await resetTestDatabase();
    mockDsr.mockResolvedValue({ title: 'Diary', tags: [] });
    const doc = new Y.Doc();
    doc.getText('body').insert(0, 'Body');
    mockGetNotePayload.mockResolvedValue(Y.encodeStateAsUpdate(doc));
});

describe('pulling notes on the zero-knowledge drive', () => {
    it('records a new note from the zero-knowledge drive as on it, read with its provider', async () => {
        await sync().handleRemoteNote(header('zk-file'), true);

        expect(drives).toEqual([JOURNAL_PRIVATE_DRIVE.alias]);
        const record = await getSyncRecord(NOTE_ID);
        expect(record?.remoteFileId).toBe('zk-file');
        expect(record?.zkDrive).toBe(true);
    });

    it('skips the public copy on the journal drive of a note on the zero-knowledge drive', async () => {
        await upsertSyncRecord({ localId: NOTE_ID, entityType: 'note', remoteFileId: 'zk-file', versionTag: 'zk-file-v1', syncStatus: 'synced', zkDrive: true });

        await sync().handleRemoteNote(header('copy-file'));

        expect(mockDsr).not.toHaveBeenCalled();
        expect((await getSyncRecord(NOTE_ID))?.remoteFileId).toBe('zk-file');
    });
});

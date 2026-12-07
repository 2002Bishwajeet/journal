/**
 * #1540: a pulled note from the zero-knowledge drive is recorded as on it, and the journal drive's
 * file of such a note (its public copy, same uniqueId) is never pulled over it. Its tags come only
 * from the encrypted content and are filtered locally; a note shared with people is still pushed
 * to the journal drive.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestDatabase, closeTestDatabase, resetTestDatabase } from './testDb';
import { getNotesForListByTag, getSyncRecord, getUnresolvedSyncErrors, recordSyncError, saveAppState, saveDocumentUpdate, upsertSearchIndex, upsertSyncRecord } from '@/lib/db/queries';
import { fakeDotYouClient, fakeOnlineContext } from './fakes';

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
import { setTestDb } from './pgliteMock';

const { mockDsr, mockGetNotePayload, mockCreateNote, mockProcessChanges, mockGetNote, drives, zk } = vi.hoisted(() => ({
    mockDsr: vi.fn(),
    mockGetNote: vi.fn(),
    mockProcessChanges: vi.fn(),
    mockGetNotePayload: vi.fn(),
    mockCreateNote: vi.fn(),
    drives: [] as string[],
    zk: { enabled: false, ready: true },
}));
vi.mock('@/lib/homebase/zk', () => ({ isZkEnabled: () => zk.enabled, zkDriveReady: async () => zk.ready }));
vi.mock('@/lib/homebase/NotesDriveProvider', () => ({
    NotesDriveProvider: class NotesDriveProvider {
        #alias: string;
        constructor(_client: unknown, drive?: { alias: string }) {
            this.#alias = drive?.alias ?? 'journal drive';
        }
        dsrToContent = (...args: unknown[]) => {
            drives.push(this.#alias);
            return mockDsr(...args);
        };
        getNotePayload = mockGetNotePayload;
        getNote = (...args: unknown[]) => mockGetNote(this.#alias, ...args);
        createNote = (...args: unknown[]) => {
            drives.push(this.#alias);
            return mockCreateNote(...args);
        };
    },
}));
vi.mock('@/lib/homebase/FolderDriveProvider', () => ({
    FolderDriveProvider: class FolderDriveProvider { constructor() {} },
}));
vi.mock('@/lib/homebase/InboxProcessor', () => ({
    InboxProcessor: class InboxProcessor { processChanges = mockProcessChanges; },
}));

import { SyncService } from '@/lib/homebase/SyncService';
import { JOURNAL_PRIVATE_DRIVE, MAIN_FOLDER_ID, PUBLIC_COPY_DATA_TYPE, STORAGE_KEY_LAST_SYNC } from '@/lib/homebase/config';
import type { DocumentMetadata } from '@/types';

const NOTE_ID = '15401540-1540-4154-8154-000000000001';
const header = (fileId: string, uniqueId = NOTE_ID) =>
    ({ fileId, fileMetadata: { versionTag: `${fileId}-v1`, updated: 1, created: 1, appData: { uniqueId, groupId: MAIN_FOLDER_ID } } }) as never;
const sync = () => new SyncService(fakeDotYouClient(), fakeOnlineContext());

let testDb: Awaited<ReturnType<typeof createTestDatabase>>;
beforeAll(async () => {
    testDb = await createTestDatabase();
    setTestDb(testDb);
});
afterAll(async () => {
    await closeTestDatabase();
});
beforeEach(async () => {
    vi.clearAllMocks();
    drives.length = 0;
    zk.enabled = false;
    zk.ready = true;
    await resetTestDatabase();
    mockCreateNote.mockResolvedValue({ fileId: 'new-file', versionTag: 'new-v1' });
    mockGetNote.mockResolvedValue(null);
    mockProcessChanges.mockResolvedValue({ folders: [], notes: [], zkNotes: [], invitations: [] });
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

    // #1542: an edit the owner's websocket reports, of a note they share with the host through Private Share
    it("opens a peer's note on their zero-knowledge drive through its share, from the owner", async () => {
        const OWNER = 'frodo.dotyou.cloud';
        await upsertSyncRecord({ localId: NOTE_ID, entityType: 'note', remoteFileId: 'peer-file', versionTag: 'peer-file-v0', syncStatus: 'synced', authorOdinId: OWNER, zkDrive: true });
        const edited = header('peer-file');

        await sync().handleRemoteNote(edited, true);

        expect(mockDsr).toHaveBeenCalledWith(edited, true, OWNER);
        expect(drives).toEqual([JOURNAL_PRIVATE_DRIVE.alias]);
        expect(mockGetNotePayload).toHaveBeenCalledWith('peer-file', OWNER, 1);
        expect((await getSyncRecord(NOTE_ID))?.versionTag).toBe('peer-file-v1');
    });

    it('skips the public copy on the journal drive of a note on the zero-knowledge drive', async () => {
        await upsertSyncRecord({ localId: NOTE_ID, entityType: 'note', remoteFileId: 'zk-file', versionTag: 'zk-file-v1', syncStatus: 'synced', zkDrive: true });

        await sync().handleRemoteNote(header('copy-file'));

        expect(mockDsr).not.toHaveBeenCalled();
        expect((await getSyncRecord(NOTE_ID))?.remoteFileId).toBe('zk-file');
    });

    it('skips a public copy by its dataType, before any record says the note is on the zero-knowledge drive', async () => {
        const copy = header('copy-file') as { fileMetadata: { appData: Record<string, unknown> } };
        copy.fileMetadata.appData.dataType = PUBLIC_COPY_DATA_TYPE;

        await sync().handleRemoteNote(copy as never);

        expect(mockDsr).not.toHaveBeenCalled();
        expect(await getSyncRecord(NOTE_ID)).toBeNull();
    });

    it('retries a failed first pull on the journal drive when the note is not on the zero-knowledge drive', async () => {
        zk.enabled = true;
        await recordSyncError(NOTE_ID, 'note', 'pull', 'could not read');
        await testDb.query('UPDATE sync_errors SET next_retry_at = NULL');
        mockGetNote.mockImplementation(async (alias: string) => (alias === 'journal drive' ? header('journal-file') : null));

        await sync().pullChanges();

        expect(mockGetNote.mock.calls.map(([alias]) => alias)).toEqual([JOURNAL_PRIVATE_DRIVE.alias, 'journal drive']);
        const record = await getSyncRecord(NOTE_ID);
        expect(record?.remoteFileId).toBe('journal-file');
        expect(record?.zkDrive).toBe(false);
    });

    it('pulls the whole zero-knowledge drive on a device that opted in after its last sync', async () => {
        zk.enabled = true;
        await saveAppState(STORAGE_KEY_LAST_SYNC, 1000);

        await sync().pullChanges();

        expect(mockProcessChanges).toHaveBeenCalledWith(1000, undefined);
    });

    it('pulls the rest of a page when one file on it will not open', async () => {
        const UNREADABLE_ID = '15401540-1540-4154-8154-000000000002';
        // A file whose key header won't open comes back with no content
        mockDsr.mockImplementation(async (file: { fileId: string }) => (file.fileId === 'unreadable' ? null : { title: 'Diary', tags: [] }));
        mockProcessChanges.mockResolvedValue({
            folders: [],
            notes: [],
            zkNotes: [header('unreadable', UNREADABLE_ID), header('zk-file')],
            invitations: [],
        });

        const { notes } = await sync().pullChanges();

        expect(notes).toBe(1);
        expect((await getSyncRecord(NOTE_ID))?.zkDrive).toBe(true);
        expect(await getSyncRecord(UNREADABLE_ID)).toBeNull();
        expect((await getUnresolvedSyncErrors()).map((e) => e.entityId)).toEqual([UNREADABLE_ID]);
    });
});

describe('tags of notes on the zero-knowledge drive', () => {
    it('are read from the encrypted content and filtered locally, with no tag ids in the header', async () => {
        mockDsr.mockResolvedValue({ title: 'Diary', tags: ['health'] });

        // The header has no appData.tags, as the zero-knowledge drive stores it
        await sync().handleRemoteNote(header('zk-file'), true);

        expect((await getNotesForListByTag('health')).map((n) => n.docId)).toEqual([NOTE_ID]);
        expect(await getNotesForListByTag('work')).toEqual([]);
    });
});

describe('pushing a new note with private notes on', () => {
    const pending = async (metadata: Partial<DocumentMetadata>) => {
        const doc = new Y.Doc();
        doc.getText('body').insert(0, 'Body');
        await saveDocumentUpdate(NOTE_ID, Y.encodeStateAsUpdate(doc));
        await upsertSearchIndex({
            docId: NOTE_ID,
            title: 'Diary',
            plainTextContent: 'Body',
            metadata: { title: 'Diary', folderId: MAIN_FOLDER_ID, tags: [], excludeFromAI: false, ...metadata } as DocumentMetadata,
        });
        await upsertSyncRecord({ localId: NOTE_ID, entityType: 'note', syncStatus: 'pending' });
        await sync().pushNote((await getSyncRecord(NOTE_ID))!);
    };

    it('creates a private note on the zero-knowledge drive', async () => {
        zk.enabled = true;
        await pending({});

        expect(drives).toEqual([JOURNAL_PRIVATE_DRIVE.alias]);
        expect((await getSyncRecord(NOTE_ID))?.zkDrive).toBe(true);
    });

    it('creates a note on the journal drive while this device holds no key for the zero-knowledge drive', async () => {
        zk.enabled = true;
        zk.ready = false;
        await pending({});

        expect(drives).toEqual(['journal drive']);
        expect((await getSyncRecord(NOTE_ID))?.zkDrive).toBe(false);
    });

    it('creates a note shared with people on the journal drive, where its ACL can name them', async () => {
        zk.enabled = true;
        await pending({ isCollaborative: true, circleIds: ['c1'], recipients: ['a.id'] });

        expect(drives).toEqual(['journal drive']);
        expect((await getSyncRecord(NOTE_ID))?.zkDrive).toBe(false);
    });
});

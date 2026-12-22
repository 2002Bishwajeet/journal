/**
 * #1541: after the opt-in, the identity's private notes move from the journal drive to the
 * zero-knowledge drive, one at a time. A note's old file is deleted only after its copy was read
 * back (copyNoteFrom, see zkPrivateNotes.test.ts), and its record then names the copy. Public notes
 * stay, shared ones wait, a failed note doesn't stop the rest, a stopped run resumes, and a move
 * made on another device is taken over. The drive providers are stubbed per test.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestDatabase, closeTestDatabase, resetTestDatabase } from './testDb';
import { getAppState, getSearchIndexEntry, getSyncRecord, markPendingDelete, saveDocumentUpdate, updateSyncStatus, upsertSearchIndex, upsertSyncRecord } from '@/lib/db/queries';
import { fakeDotYouClient, fakeOnlineContext } from './fakes';

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
import { setTestDb } from './pgliteMock';

type Header = { fileId: string; fileMetadata: { versionTag: string; updated: number; created: number; appData: { uniqueId: string; groupId: string; content: string; dataType: number } } };

const { mockGetNote, mockCopy, mockDelete, mockDsr, mockGetNotePayload, mockCanShare, mockShare, remote, zk } = vi.hoisted(() => ({
    mockGetNote: vi.fn(),
    mockCanShare: vi.fn(),
    mockShare: vi.fn(),
    mockCopy: vi.fn(),
    mockDelete: vi.fn(),
    mockDsr: vi.fn(),
    mockGetNotePayload: vi.fn(),
    // What each drive answers for a uniqueId, set per test
    remote: { journal: {} as Record<string, Header | null>, zk: {} as Record<string, Header | null> },
    zk: { enabled: true, ready: true },
}));
vi.mock('@/lib/homebase/zk', () => ({ isZkEnabled: () => zk.enabled, zkDriveReady: async () => zk.ready }));
vi.mock('@/lib/homebase/NotesDriveProvider', () => ({
    NotesDriveProvider: class NotesDriveProvider {
        #drive: 'zk' | 'journal';
        constructor(_client: unknown, drive?: { alias: string }) {
            this.#drive = drive?.alias === '05ccb3a80d2741f5af7b3a333379f703' ? 'zk' : 'journal';
        }
        getNote = (uniqueId: string, author: unknown, options: { decrypt?: boolean }) => mockGetNote(this.#drive, uniqueId, options, author);
        copyNoteFrom = (_source: unknown, from: Header) => mockCopy(from);
        deleteNote = (fileId: string) => mockDelete(this.#drive, fileId);
        dsrToContent = mockDsr;
        getNotePayload = mockGetNotePayload;
        canSharePrivately = mockCanShare;
        makeNoteCollaborative = mockShare;
    },
}));
vi.mock('@/lib/homebase/FolderDriveProvider', () => ({
    FolderDriveProvider: class FolderDriveProvider { constructor() {} },
}));
vi.mock('@/lib/homebase/InboxProcessor', () => ({
    InboxProcessor: class InboxProcessor {},
}));

import { SyncService } from '@/lib/homebase/SyncService';
import { JOURNAL_DATA_TYPE, MAIN_FOLDER_ID, MOVING_COPY_DATA_TYPE } from '@/lib/homebase/config';
import { ZK_MOVE_KEY, type ZkMoveProgress } from '@/lib/homebase/sync/zkMove';
import type { DocumentMetadata } from '@/types';

const id = (n: number) => `15411541-1541-4154-8154-00000000000${n}`;
const header = (fileId: string, uniqueId: string, content: object = { title: 'Diary' }, dataType = JOURNAL_DATA_TYPE): Header => ({
    fileId,
    fileMetadata: { versionTag: `${fileId}-v1`, updated: 1, created: 1, appData: { uniqueId, groupId: MAIN_FOLDER_ID, content: JSON.stringify(content), dataType } },
});
const sync = () => new SyncService(fakeDotYouClient(), fakeOnlineContext());
const progress = () => getAppState<ZkMoveProgress>(ZK_MOVE_KEY);
const copied = () => mockCopy.mock.calls.map(([from]) => (from as Header).fileMetadata.appData.uniqueId);
const deleted = () => mockDelete.mock.calls.map(([drive, fileId]) => `${drive}/${fileId}`);
const outage = () => Object.assign(new Error('Service Unavailable'), { isAxiosError: true, response: { status: 503 } });

// The note's Yjs content, here and in its copy alike
const BODY = (() => {
    const doc = new Y.Doc();
    doc.getText('body').insert(0, 'Body');
    return Y.encodeStateAsUpdate(doc);
})();

/** A synced note on the journal drive, its copy ready to be found on the zero-knowledge drive once made. */
async function seed(n: number, metadata: Partial<DocumentMetadata> = {}) {
    await saveDocumentUpdate(id(n), BODY);
    await upsertSearchIndex({
        docId: id(n),
        title: `Note ${n}`,
        plainTextContent: 'Body',
        metadata: { title: `Note ${n}`, folderId: MAIN_FOLDER_ID, tags: [], excludeFromAI: false, ...metadata } as DocumentMetadata,
    });
    await upsertSyncRecord({ localId: id(n), entityType: 'note', remoteFileId: `old-${n}`, versionTag: `old-${n}-v1`, syncStatus: 'synced' });
    remote.journal[id(n)] = header(`old-${n}`, id(n));
    remote.zk[id(n)] = header(`zk-${n}`, id(n));
}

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
    zk.enabled = true;
    zk.ready = true;
    remote.journal = {};
    remote.zk = {};
    await resetTestDatabase();
    mockGetNote.mockImplementation(async (drive: 'zk' | 'journal', uniqueId: string) => remote[drive][uniqueId] ?? null);
    mockCopy.mockImplementation(async (from: Header) => `zk-${from.fileId.slice(4)}`);
    mockDelete.mockResolvedValue(undefined);
    mockDsr.mockImplementation(async (file: Header) => JSON.parse(file.fileMetadata.appData.content));
    mockGetNotePayload.mockResolvedValue(BODY);
    mockCanShare.mockResolvedValue(false);
    mockShare.mockResolvedValue({ versionTag: 'v2', unsealed: [], failed: [] });
});

describe('moving the notes from before the opt-in to the zero-knowledge drive', () => {
    it('copies a private note, deletes its old file only after the copy, and points the note at the copy', async () => {
        await seed(1);

        await sync().moveNotesToZk();

        expect(copied()).toEqual([id(1)]);
        expect(deleted()).toEqual(['journal/old-1']);
        expect(mockCopy.mock.invocationCallOrder[0]).toBeLessThan(mockDelete.mock.invocationCallOrder[0]);
        const record = await getSyncRecord(id(1));
        expect(record).toMatchObject({ remoteFileId: 'zk-1', versionTag: 'zk-1-v1', zkDrive: true, syncStatus: 'synced' });
        expect((await getSearchIndexEntry(id(1)))?.title).toBe('Diary');
        expect(await progress()).toEqual({ moved: 1, total: 1, failed: [], notMoved: [] });
    });

    it('moves one note at a time, so their images are never in memory together', async () => {
        await seed(1);
        await seed(2);
        await seed(3);
        let inFlight = 0;
        let most = 0;
        mockCopy.mockImplementation(async (from: Header) => {
            most = Math.max(most, ++inFlight);
            await new Promise((resolve) => setTimeout(resolve, 5));
            inFlight--;
            return `zk-${from.fileId.slice(4)}`;
        });

        await sync().moveNotesToZk();

        expect(copied()).toHaveLength(3);
        expect(most).toBe(1);
    });

    it('leaves public notes where they are, even one only the server knows is public', async () => {
        await seed(1, { isPublic: true });
        await seed(2);
        remote.journal[id(2)] = header('old-2', id(2), { title: 'Diary', isPublic: true });

        await sync().moveNotesToZk();

        expect(mockGetNote.mock.calls.some(([, uniqueId]) => uniqueId === id(1))).toBe(false);
        expect(copied()).toEqual([]);
        expect(deleted()).toEqual([]);
        expect((await getSyncRecord(id(1)))?.zkDrive).toBe(false);
        expect((await getSyncRecord(id(2)))?.remoteFileId).toBe('old-2');
        expect(await progress()).toEqual({ moved: 0, total: 0, failed: [], notMoved: [] });
    });

    // #1542: a shared note moves once everyone it's shared with can open it through Private Share
    const SHARED = { title: 'Diary', isCollaborative: true, recipients: ['sam.dotyou.cloud'], odinIds: ['pip.dotyou.cloud'], circleIds: ['c1'] };

    it('lists a shared note as not moved yet while someone it\'s shared with has no private notes, and tries it once per launch', async () => {
        await seed(1, { isCollaborative: true, odinIds: ['pip.dotyou.cloud'] });
        remote.journal[id(1)] = header('old-1', id(1), SHARED);
        const service = sync();

        await service.moveNotesToZk();

        expect(mockCanShare).toHaveBeenCalledWith(['sam.dotyou.cloud', 'pip.dotyou.cloud']);
        expect(copied()).toEqual([]);
        expect(deleted()).toEqual([]);
        expect(await progress()).toEqual({ moved: 0, total: 0, failed: [], notMoved: [{ id: id(1), title: 'Note 1' }] });

        mockGetNote.mockClear();
        await service.moveNotesToZk();
        expect(mockGetNote).not.toHaveBeenCalled();
        expect(await progress()).toEqual({ moved: 0, total: 0, failed: [], notMoved: [{ id: id(1), title: 'Note 1' }] });
    });

    it('moves a shared note once everyone can open it privately: shares the copy with them, then deletes the old file', async () => {
        await seed(1, { isCollaborative: true, odinIds: ['pip.dotyou.cloud'] });
        remote.journal[id(1)] = header('old-1', id(1), SHARED);
        mockCanShare.mockResolvedValue(true);
        mockDelete.mockImplementation(async () => { expect(mockShare).toHaveBeenCalled(); });

        await sync().moveNotesToZk();

        expect(copied()).toEqual([id(1)]);
        expect(mockShare).toHaveBeenCalledWith(id(1), expect.objectContaining({
            circleIds: ['c1'], recipients: ['sam.dotyou.cloud'], odinIds: ['pip.dotyou.cloud'], folderId: MAIN_FOLDER_ID,
        }), expect.any(String), 'zk-1');
        expect(deleted()).toEqual(['journal/old-1']);
        expect((await getSyncRecord(id(1)))?.zkDrive).toBe(true);
    });

    it('carries the named editors to the copy (#1656)', async () => {
        const named = { recipients: ['sam.dotyou.cloud'], editorOdinIds: ['sam.dotyou.cloud'] };
        await seed(1, { isCollaborative: true, ...named });
        remote.journal[id(1)] = header('old-1', id(1), { title: 'Diary', isCollaborative: true, ...named });
        mockCanShare.mockResolvedValue(true);

        await sync().moveNotesToZk();

        expect(mockShare).toHaveBeenCalledWith(id(1), expect.objectContaining(named), expect.any(String), 'zk-1');
    });

    it('keeps the old file of a shared note whose copy couldn\'t be shared with everyone, for a retry', async () => {
        await seed(1, { isCollaborative: true });
        remote.journal[id(1)] = header('old-1', id(1), SHARED);
        mockCanShare.mockResolvedValue(true);
        mockShare.mockResolvedValue({ versionTag: 'v2', unsealed: [], failed: ['sam.dotyou.cloud'] });

        await sync().moveNotesToZk();

        expect(deleted()).toEqual([]);
        expect((await getSyncRecord(id(1)))?.zkDrive).toBe(false);
        expect((await progress())?.failed).toEqual([{ id: id(1), title: 'Note 1' }]);
    });

    it('leaves a shared note with unpushed edits for a later run', async () => {
        await seed(1, { isCollaborative: true, odinIds: ['sam.dotyou.cloud'] });
        await updateSyncStatus(id(1), 'pending');

        await sync().moveNotesToZk();

        expect(mockGetNote).not.toHaveBeenCalled();
        expect((await getSyncRecord(id(1)))?.zkDrive).toBe(false);
    });

    it('moves the rest when one note fails, keeps the failed one where it was, and moves it on a retry', async () => {
        await seed(1);
        await seed(2);
        mockCopy.mockImplementation(async (from: Header) => {
            if (from.fileMetadata.appData.uniqueId === id(1)) throw new Error("The copy of note doesn't match it");
            return 'zk-2';
        });

        await sync().moveNotesToZk();

        expect(deleted()).toEqual(['journal/old-2']);
        expect((await getSyncRecord(id(1)))).toMatchObject({ remoteFileId: 'old-1', zkDrive: false });
        expect(await progress()).toEqual({ moved: 1, total: 2, failed: [{ id: id(1), title: 'Note 1' }], notMoved: [] });

        mockCopy.mockResolvedValue('zk-1');
        await sync().moveNotesToZk();

        expect((await getSyncRecord(id(1)))).toMatchObject({ remoteFileId: 'zk-1', zkDrive: true });
        expect(await progress()).toEqual({ moved: 2, total: 2, failed: [], notMoved: [] });
    });

    it('stops at an outage (offline, signed out) and the next run moves what is left', async () => {
        await seed(1);
        await seed(2);
        mockCopy.mockRejectedValueOnce(outage());

        await sync().moveNotesToZk();

        expect(mockCopy).toHaveBeenCalledTimes(1);
        expect(deleted()).toEqual([]);
        expect(await progress()).toEqual({ moved: 0, total: 2, failed: [], notMoved: [] });

        await sync().moveNotesToZk();

        expect(deleted().sort()).toEqual(['journal/old-1', 'journal/old-2']);
        expect(await progress()).toEqual({ moved: 2, total: 2, failed: [], notMoved: [] });
    });

    it('lists a note only the server knows is shared as not moved yet, and leaves it', async () => {
        await seed(1);
        remote.journal[id(1)] = header('old-1', id(1), SHARED);

        await sync().moveNotesToZk();

        expect(copied()).toEqual([]);
        expect(deleted()).toEqual([]);
        expect(await progress()).toEqual({ moved: 0, total: 0, failed: [], notMoved: [{ id: id(1), title: 'Note 1' }] });
    });

    it("never copies a note whose header content it can't read", async () => {
        await seed(1);
        remote.journal[id(1)] = { ...header('old-1', id(1)), fileMetadata: { ...header('old-1', id(1)).fileMetadata, appData: { ...header('old-1', id(1)).fileMetadata.appData, content: 'not json' } } };

        await sync().moveNotesToZk();

        expect(copied()).toEqual([]);
        expect(deleted()).toEqual([]);
        expect((await progress())?.failed).toEqual([{ id: id(1), title: 'Note 1' }]);
    });

    it('keeps the old file when copying it fails, as when the note changed on another device meanwhile', async () => {
        await seed(1);
        mockCopy.mockRejectedValue(new Error('Note changed while it was being moved'));

        await sync().moveNotesToZk();

        expect(deleted()).toEqual([]);
        expect((await getSyncRecord(id(1)))?.zkDrive).toBe(false);
        expect((await progress())?.failed).toEqual([{ id: id(1), title: 'Note 1' }]);
    });

    it('deletes the copy, and leaves the old file to the pending delete, when the note is deleted here while it is copied', async () => {
        await seed(1);
        mockCopy.mockImplementation(async () => {
            await markPendingDelete(id(1));
            return 'zk-1';
        });

        await sync().moveNotesToZk();

        expect(deleted()).toEqual(['zk/zk-1']);
        expect((await getSyncRecord(id(1)))).toMatchObject({ remoteFileId: 'old-1', syncStatus: 'pending_delete', zkDrive: false });
        expect(await progress()).toEqual({ moved: 0, total: 0, failed: [], notMoved: [] });
    });

    it('deletes an unfinished copy of a note whose old file is gone, rather than take it over', async () => {
        await seed(1);
        remote.journal[id(1)] = null;
        remote.zk[id(1)] = header('zk-1', id(1), { title: 'Diary' }, MOVING_COPY_DATA_TYPE);

        await sync().moveNotesToZk();

        expect(deleted()).toEqual(['zk/zk-1']);
        expect((await getSyncRecord(id(1)))).toMatchObject({ remoteFileId: 'old-1', zkDrive: false });
    });

    it('leaves a note deleted here while the run was on', async () => {
        await seed(1);
        await seed(2);
        mockCopy.mockImplementationOnce(async (from: Header) => {
            await markPendingDelete(from.fileMetadata.appData.uniqueId === id(1) ? id(2) : id(1));
            return 'zk';
        });

        await sync().moveNotesToZk();

        expect(mockCopy).toHaveBeenCalledTimes(1);
        expect(deleted()).toHaveLength(1);
        expect(await progress()).toEqual({ moved: 1, total: 1, failed: [], notMoved: [] });
    });

    it('takes over a note moved by another device, or by a run that stopped after deleting the old file', async () => {
        await seed(1);
        remote.journal[id(1)] = null;

        await sync().moveNotesToZk();

        expect(copied()).toEqual([]);
        expect(deleted()).toEqual([]);
        expect((await getSyncRecord(id(1)))).toMatchObject({ remoteFileId: 'zk-1', zkDrive: true });
        expect(await progress()).toEqual({ moved: 1, total: 1, failed: [], notMoved: [] });
    });

    it('keeps a note whose old file another device deleted in its move, and points it at the copy', async () => {
        await seed(1);

        await sync().handleDeletedNote({ fileMetadata: { appData: { uniqueId: id(1) } } });

        expect(await getSearchIndexEntry(id(1))).not.toBeNull();
        expect((await getSyncRecord(id(1)))).toMatchObject({ remoteFileId: 'zk-1', zkDrive: true });
    });

    // #1542: a note shared with the host, which its owner moved and shared again through Private Share
    it('keeps a note shared with the host whose owner moved it, reading the copy from the owner', async () => {
        await seed(1);
        await upsertSyncRecord({ localId: id(1), entityType: 'note', remoteFileId: 'old-1', syncStatus: 'synced', authorOdinId: 'frodo.dotyou.cloud' });

        await sync().handleDeletedNote({ fileMetadata: { appData: { uniqueId: id(1) } } });

        expect(mockGetNote).toHaveBeenCalledWith('zk', id(1), { decrypt: false }, 'frodo.dotyou.cloud');
        expect(await getSearchIndexEntry(id(1))).not.toBeNull();
        expect((await getSyncRecord(id(1)))).toMatchObject({ remoteFileId: 'zk-1', zkDrive: true });
    });

    it('deletes a note whose old file was deleted when its only copy is an unfinished one', async () => {
        await seed(1);
        remote.zk[id(1)] = header('zk-1', id(1), { title: 'Diary' }, MOVING_COPY_DATA_TYPE);

        await sync().handleDeletedNote({ fileMetadata: { appData: { uniqueId: id(1) } } });

        expect(await getSyncRecord(id(1))).toBeNull();
    });

    it('never pulls an unfinished copy as the note, nor its delete', async () => {
        await seed(1);
        const unfinished = header('zk-1', id(1), { title: 'Copy' }, MOVING_COPY_DATA_TYPE);

        await sync().handleRemoteNote(unfinished as never, true);
        await sync().handleDeletedNote({ fileMetadata: { appData: { uniqueId: id(1), dataType: MOVING_COPY_DATA_TYPE } } }, true);

        expect((await getSyncRecord(id(1)))).toMatchObject({ remoteFileId: 'old-1', zkDrive: false });
        expect((await getSearchIndexEntry(id(1)))?.title).toBe('Note 1');
    });

    it('still deletes a note whose file was deleted and has no copy on the zero-knowledge drive', async () => {
        await seed(1);
        remote.zk[id(1)] = null;

        await sync().handleDeletedNote({ fileMetadata: { appData: { uniqueId: id(1) } } });

        expect(await getSearchIndexEntry(id(1))).toBeNull();
        expect(await getSyncRecord(id(1))).toBeNull();
    });

    it('runs once at a time: a second call joins the running move', async () => {
        await seed(1);

        await Promise.all([sync().moveNotesToZk(), sync().moveNotesToZk()]);

        expect(copied()).toEqual([id(1)]);
    });

    it('does nothing while this device holds no key for the zero-knowledge drive', async () => {
        await seed(1);
        zk.ready = false;

        await sync().moveNotesToZk();

        expect(mockGetNote).not.toHaveBeenCalled();
        expect(await progress()).toBeNull();
    });
});

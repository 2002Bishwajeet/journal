/**
 * #1554: who a note is shared with is the owner's to say. A collaborator's save carries the sharing
 * its copy read when the note was shared with it, which may be stale or, as with #1542's Private
 * Share copies, missing. The owner's pull of that save keeps the owner's sharing and pushes it back.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import type { EncryptedKeyHeader } from '@homebase-id/js-lib/core';
import * as Y from 'yjs';
import { createTestDatabase, closeTestDatabase, resetTestDatabase } from './testDb';
import { getSearchIndexEntry, getSyncRecord, saveDocumentUpdate, upsertSearchIndex, upsertSyncRecord } from '@/lib/db/queries';
import { serializeKeyHeader } from '@/lib/utils';
import { fakeDotYouClient, fakeOnlineContext } from './fakes';
import type { DocumentMetadata, SyncRecord } from '@/types';

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
import { setTestDb } from './pgliteMock';

const { mockDsr, mockGetNotePayload } = vi.hoisted(() => ({ mockDsr: vi.fn(), mockGetNotePayload: vi.fn() }));
vi.mock('@/lib/homebase/NotesDriveProvider', () => ({
    NotesDriveProvider: class NotesDriveProvider {
        dsrToContent = mockDsr;
        getNotePayload = mockGetNotePayload;
        constructor() {}
    },
}));
vi.mock('@/lib/homebase/FolderDriveProvider', () => ({
    FolderDriveProvider: class FolderDriveProvider { constructor() {} },
}));
vi.mock('@/lib/homebase/InboxProcessor', () => ({
    InboxProcessor: class InboxProcessor { constructor() {} },
}));

import { SyncService } from '@/lib/homebase/SyncService';
import { MAIN_FOLDER_ID } from '@/lib/homebase/config';

const NOTE_ID = '15541554-1554-4155-8155-000000000002';
const OWNER = 'frodo.dotyou.cloud';
const PEER = 'sam.dotyou.cloud';
const KEY_HEADER = { encryptionVersion: 1, type: 'aes', iv: 'aXY=', encryptedAesKey: 'aXY=' } as unknown as EncryptedKeyHeader;

const SHARED: DocumentMetadata = {
    title: 'Private share',
    folderId: MAIN_FOLDER_ID,
    tags: [],
    timestamps: { created: '2026-12-01T00:00:00.000Z', modified: '2026-12-01T00:00:00.000Z' },
    excludeFromAI: true,
    isCollaborative: true,
    circleIds: ['circle-of-sam'],
    recipients: [PEER],
    lastEditedBy: OWNER,
};

function textUpdate(text: string): Uint8Array {
    const d = new Y.Doc();
    d.getText('body').insert(0, text);
    const u = Y.encodeStateAsUpdate(d);
    d.destroy();
    return u;
}

// One update on both sides: the merge adds nothing, so only the sharing can leave the note pending
const BODY = textUpdate('Body');

const header = {
    fileId: 'note-file-1',
    sharedSecretEncryptedKeyHeader: KEY_HEADER,
    fileMetadata: { versionTag: 'v2', updated: 1764547200000, appData: { uniqueId: NOTE_ID, groupId: MAIN_FOLDER_ID } },
} as never;

let db: PGlite;
beforeAll(async () => {
    db = await createTestDatabase();
    setTestDb(db);
});
afterAll(async () => { await closeTestDatabase(); });

beforeEach(async () => {
    await resetTestDatabase();
    vi.clearAllMocks();
    mockGetNotePayload.mockResolvedValue(BODY);
    await saveDocumentUpdate(NOTE_ID, BODY);
    await upsertSearchIndex({ docId: NOTE_ID, title: SHARED.title, plainTextContent: 'Body', metadata: SHARED });
    await upsertSyncRecord({
        localId: NOTE_ID, entityType: 'note', syncStatus: 'synced', remoteFileId: 'note-file-1',
        versionTag: 'v1', contentHash: 'stale', encryptedKeyHeader: serializeKeyHeader(KEY_HEADER),
    } as SyncRecord);
});

const pull = () => new SyncService(fakeDotYouClient(OWNER), fakeOnlineContext()).handleRemoteNote(header);

describe("the owner's pull of a collaborator's save (#1554)", () => {
    it('keeps the circles and people the note is shared with, and pushes them back', async () => {
        mockDsr.mockResolvedValue({ title: 'Private share', tags: [], isCollaborative: true, lastEditedBy: PEER });

        await pull();

        const entry = await getSearchIndexEntry(NOTE_ID);
        expect(entry?.metadata).toMatchObject({ isCollaborative: true, circleIds: ['circle-of-sam'], recipients: [PEER], lastEditedBy: PEER });
        expect((await getSyncRecord(NOTE_ID))?.syncStatus).toBe('pending');
    });

    it("takes the owner's own change from another device", async () => {
        mockDsr.mockResolvedValue({ title: 'Private share', tags: [], isCollaborative: false, lastEditedBy: OWNER });

        await pull();

        const entry = await getSearchIndexEntry(NOTE_ID);
        expect(entry?.metadata.isCollaborative).toBe(false);
        expect(entry?.metadata.circleIds).toBeUndefined();
        expect((await getSyncRecord(NOTE_ID))?.syncStatus).toBe('synced');
    });

    it("takes an agent's change, made for the owner", async () => {
        mockDsr.mockResolvedValue({ title: 'Private share', tags: [], isCollaborative: true, circleIds: ['circle-of-pip'], lastEditedBy: 'agent:Claude' });

        await pull();

        expect((await getSearchIndexEntry(NOTE_ID))?.metadata.circleIds).toEqual(['circle-of-pip']);
    });
});

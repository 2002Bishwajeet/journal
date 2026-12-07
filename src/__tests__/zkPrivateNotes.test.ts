/**
 * #1540: with private notes on, a note is created on the zero-knowledge drive (encrypted, Owner only,
 * no plaintext tags), and a public note gets an unencrypted copy on the journal drive under the
 * same uniqueId, which making it private or deleting it removes. The drive SDK is stubbed at its calls.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import * as Y from 'yjs';
import { SecurityGroupType } from '@homebase-id/js-lib/core';
import { fakeDotYouClient } from './fakes';
import { createTestDatabase, closeTestDatabase, resetTestDatabase } from './testDb';
import { getCover, setCover } from '@/lib/editor/cover';
import type { DocumentMetadata } from '@/types';

const { mockUpload, mockPatch, mockGetHeader, mockGetByUid, mockDelete, mockGetPayload, mockGetThumb, zk } = vi.hoisted(() => ({
    mockUpload: vi.fn(),
    mockPatch: vi.fn(),
    mockGetHeader: vi.fn(),
    mockGetByUid: vi.fn(),
    mockDelete: vi.fn(),
    mockGetPayload: vi.fn(),
    mockGetThumb: vi.fn(),
    zk: { enabled: true },
}));
vi.mock('@homebase-id/js-lib/core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@homebase-id/js-lib/core')>()),
    uploadFile: mockUpload,
    patchFile: mockPatch,
    getFileHeader: mockGetHeader,
    getFileHeaderByUniqueId: mockGetByUid,
    deleteFile: mockDelete,
    getPayloadBytes: mockGetPayload,
    getThumbBytes: mockGetThumb,
}));
vi.mock('@/lib/share/cardImage', () => ({ renderCardImage: vi.fn(), canRenderCardImage: () => false }));
vi.mock('@homebase-id/js-lib/public', () => ({ GetProfileCard: vi.fn().mockResolvedValue(undefined) }));
vi.mock('@/lib/homebase/zk', () => ({ isZkEnabled: () => zk.enabled }));
vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
import { setTestDb } from './pgliteMock';

import { NotesDriveProvider } from '@/lib/homebase/NotesDriveProvider';
import { JOURNAL_DATA_TYPE, JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE, PUBLIC_COPY_DATA_TYPE } from '@/lib/homebase/config';
import { fileDrive, noteDrive, onZkDrive } from '@/lib/homebase/noteDrive';
import { getSyncRecord, isZkFile, markOnZkDrive, upsertSyncRecord } from '@/lib/db';
import { retargetAttachments } from '@/lib/yjs/imageRefs';

const NOTE_ID = '15401540-1540-4154-8154-154015401540';
const ZK_FILE = 'zk-file';
const COPY_FILE = 'copy-file';
const client = fakeDotYouClient();
const zkNotes = () => new NotesDriveProvider(client, JOURNAL_PRIVATE_DRIVE);
const meta = (extra: Partial<DocumentMetadata> = {}) =>
    ({ title: 'Diary', tags: ['health'], folderId: 'main', timestamps: { created: '2026-12-01T00:00:00.000Z', modified: '2026-12-01T00:00:00.000Z' }, ...extra }) as DocumentMetadata;

function blobWithImage(fileId: string): Uint8Array {
    const doc = new Y.Doc();
    const image = new Y.XmlElement('image');
    image.setAttribute('src', `attachment://${fileId}/jrnl_img0`);
    doc.getXmlFragment('prosemirror').insert(0, [image]);
    setCover(doc, { src: `attachment://${fileId}/jrnl_img1`, positionY: 40 });
    return Y.encodeStateAsUpdate(doc);
}

function zkHeader(payloadKeys: string[]) {
    return {
        fileId: ZK_FILE,
        fileMetadata: {
            versionTag: 'zk-v1',
            isEncrypted: true,
            created: 1,
            updated: 2,
            appData: { uniqueId: NOTE_ID, groupId: 'main', content: JSON.stringify({ title: 'Diary', tags: ['health'], isPublic: true }) },
            payloads: payloadKeys.map((key) => ({ key, contentType: 'image/png', lastModified: 3, thumbnails: [] })),
        },
        sharedSecretEncryptedKeyHeader: { encryptionVersion: 1, type: 'zkDrive', iv: new Uint8Array(16), encryptedAesKey: new Uint8Array(48) },
        serverMetadata: { accessControlList: { requiredSecurityGroup: 'owner' } },
    };
}

const copyHeader = (payloadKeys: string[]) => ({
    fileId: COPY_FILE,
    fileMetadata: { versionTag: 'copy-v1', payloads: payloadKeys.map((key) => ({ key })) },
});

// uploadFile args: (client, instructions, metadata, payloads, thumbnails, encrypt, onConflict)
const uploads = () => mockUpload.mock.calls.map(([, instructions, metadata]) => ({ drive: instructions.storageOptions.drive, metadata }));
// patchFile args: (client, keyHeader, instructions, metadata, payloads, thumbnails, toDeletePayloads, onConflict)
const patches = () => mockPatch.mock.calls.map(([, keyHeader, instructions, metadata, payloads, , toDelete]) => ({
    drive: instructions.file.targetDrive,
    fileId: instructions.file.fileId,
    keyHeader,
    metadata,
    keys: (payloads as Array<{ key: string }>).map((p) => p.key),
    payloads: payloads as Array<{ key: string; payload: Blob }>,
    toDelete: (toDelete as Array<{ key: string }> | undefined)?.map((p) => p.key),
}));

beforeAll(async () => {
    setTestDb(await createTestDatabase());
});
afterAll(async () => {
    await closeTestDatabase();
});
beforeEach(async () => {
    vi.clearAllMocks();
    zk.enabled = true;
    await resetTestDatabase();
    mockUpload.mockImplementation(async (_c, instructions) => ({
        file: { fileId: instructions.storageOptions.drive.alias === JOURNAL_DRIVE.alias ? COPY_FILE : ZK_FILE },
        newVersionTag: 'new-v',
    }));
    mockPatch.mockResolvedValue({ newVersionTag: 'patched-v' });
    mockGetHeader.mockImplementation(async (_c, drive) => (drive.alias === JOURNAL_PRIVATE_DRIVE.alias ? zkHeader([]) : null));
    mockGetByUid.mockResolvedValue(null);
    mockGetPayload.mockResolvedValue({ bytes: new Uint8Array([7]), contentType: 'image/png' });
});

describe('the drive a note is on', () => {
    it('is the zero-knowledge drive for a new note once private notes are on, and the journal drive without', () => {
        expect(noteDrive(null)).toEqual(JOURNAL_PRIVATE_DRIVE);
        expect(noteDrive({ remoteFileId: undefined })).toEqual(JOURNAL_PRIVATE_DRIVE);
        zk.enabled = false;
        expect(noteDrive(null)).toEqual(JOURNAL_DRIVE);
        expect(onZkDrive({ remoteFileId: undefined })).toBe(false);
    });

    it('is the journal drive for a new note shared with people', () => {
        expect(onZkDrive({ remoteFileId: undefined }, { isCollaborative: true })).toBe(false);
        expect(onZkDrive({ remoteFileId: undefined }, { isCollaborative: false })).toBe(true);
        expect(onZkDrive({ remoteFileId: ZK_FILE, zkDrive: true }, { isCollaborative: true })).toBe(true);
    });

    it('stays the drive a synced note was created on', () => {
        expect(noteDrive({ remoteFileId: 'old', zkDrive: false })).toEqual(JOURNAL_DRIVE);
        expect(noteDrive({ remoteFileId: ZK_FILE, zkDrive: true })).toEqual(JOURNAL_PRIVATE_DRIVE);
    });

    it('is looked up by fileId from the sync record for an image src', async () => {
        await upsertSyncRecord({ localId: NOTE_ID, entityType: 'note', remoteFileId: ZK_FILE, syncStatus: 'synced' });
        expect(await fileDrive(ZK_FILE)).toEqual(JOURNAL_DRIVE);
        await markOnZkDrive(NOTE_ID);
        expect(await isZkFile(ZK_FILE)).toBe(true);
        expect(await fileDrive(ZK_FILE)).toEqual(JOURNAL_PRIVATE_DRIVE);
        zk.enabled = false;
        expect(await fileDrive(ZK_FILE)).toEqual(JOURNAL_DRIVE);
    });

    it('is never moved back to the journal drive by a later upsert of the record', async () => {
        await upsertSyncRecord({ localId: NOTE_ID, entityType: 'note', syncStatus: 'pending', zkDrive: true });
        await upsertSyncRecord({ localId: NOTE_ID, entityType: 'note', remoteFileId: ZK_FILE, syncStatus: 'synced' });
        expect((await getSyncRecord(NOTE_ID))?.zkDrive).toBe(true);
    });
});

describe('a private note on the zero-knowledge drive', () => {
    it('is created encrypted and Owner only, its tags only in the encrypted content', async () => {
        await zkNotes().createNote(NOTE_ID, meta(), new Uint8Array([1]));

        expect(uploads()).toHaveLength(1);
        const [{ drive, metadata }] = uploads();
        expect(drive).toEqual(JOURNAL_PRIVATE_DRIVE);
        expect(metadata.isEncrypted).toBe(true);
        expect(metadata.accessControlList).toEqual({ requiredSecurityGroup: SecurityGroupType.Owner });
        expect(metadata.appData.tags).toBeUndefined();
        expect(JSON.parse(metadata.appData.content).tags).toEqual(['health']);
    });

    it('keeps its tag ids in the header on the journal drive', async () => {
        await new NotesDriveProvider(client).createNote(NOTE_ID, meta(), new Uint8Array([1]));
        expect(uploads()[0].metadata.appData.tags).toHaveLength(1);
    });

    it('is updated on its own drive with the cached key header, encrypted and with no public copy', async () => {
        const keyHeader = zkHeader([]).sharedSecretEncryptedKeyHeader;
        await zkNotes().updateNote(NOTE_ID, ZK_FILE, 'zk-v1', meta(), undefined, undefined, new Uint8Array([1]), keyHeader as never);

        expect(patches()).toHaveLength(1);
        const [patch] = patches();
        expect(patch.drive).toEqual(JOURNAL_PRIVATE_DRIVE);
        expect(patch.keyHeader).toBe(keyHeader);
        expect(patch.metadata.isEncrypted).toBe(true);
        expect(patch.metadata.appData.tags).toBeUndefined();
        expect(mockGetByUid).not.toHaveBeenCalled();
    });

    it('gets an image Owner only even when flagged public, with no filename in its plaintext descriptor', async () => {
        mockGetByUid.mockImplementation(async (_c, drive) => (drive.alias === JOURNAL_PRIVATE_DRIVE.alias ? zkHeader([]) : null));

        await zkNotes().addImageToNote(NOTE_ID, 'zk-v1', { file: new Blob([new Uint8Array([1])], { type: 'application/pdf' }), filename: 'scan-of-my-passport.pdf' });

        const [patch] = patches();
        expect(patch.drive).toEqual(JOURNAL_PRIVATE_DRIVE);
        expect(patch.metadata.accessControlList).toEqual({ requiredSecurityGroup: SecurityGroupType.Owner });
        expect(mockPatch.mock.calls[0][4][0].descriptorContent).toBe('application/pdf');
    });
});

describe('the public copy of a note on the zero-knowledge drive', () => {
    it('is written unencrypted to the journal drive with its images, under the same uniqueId', async () => {
        mockGetHeader.mockImplementation(async (_c, drive) => (drive.alias === JOURNAL_PRIVATE_DRIVE.alias ? zkHeader(['jrnl_txt', 'jrnl_img0', 'jrnl_img1']) : null));

        await zkNotes().updateNote(NOTE_ID, ZK_FILE, 'zk-v1', meta({ isPublic: true }), undefined, undefined, blobWithImage(ZK_FILE));

        const [own, copy] = patches();
        // The note itself stays private
        expect(own.drive).toEqual(JOURNAL_PRIVATE_DRIVE);
        expect(own.metadata.isEncrypted).toBe(true);
        expect(own.metadata.accessControlList).toEqual({ requiredSecurityGroup: SecurityGroupType.Owner });
        // The copy is created, then filled
        expect(uploads()).toHaveLength(1);
        expect(uploads()[0].drive).toEqual(JOURNAL_DRIVE);
        expect(uploads()[0].metadata.appData.uniqueId).toBe(NOTE_ID);
        expect(uploads()[0].metadata.isEncrypted).toBe(false);
        expect(copy.drive).toEqual(JOURNAL_DRIVE);
        expect(copy.fileId).toBe(COPY_FILE);
        expect(copy.keyHeader).toBeUndefined();
        expect(copy.metadata.isEncrypted).toBe(false);
        expect(copy.metadata.accessControlList).toEqual({ requiredSecurityGroup: SecurityGroupType.Anonymous });
        expect(copy.keys).toEqual(['jrnl_txt', 'jrnl_img0', 'jrnl_img1']);

        // Its srcs point at the copy, as the share page only shows the note's own images
        const doc = new Y.Doc();
        Y.applyUpdate(doc, new Uint8Array(await copy.payloads[0].payload.arrayBuffer()));
        expect(doc.getXmlFragment('prosemirror').toArray().map((n) => (n as Y.XmlElement).getAttribute('src'))).toEqual([`attachment://${COPY_FILE}/jrnl_img0`]);
        expect(getCover(doc)?.src).toBe(`attachment://${COPY_FILE}/jrnl_img1`);
    });

    it('copies only the images it lacks, and drops the ones the note no longer has', async () => {
        mockGetByUid.mockImplementation(async (_c, drive) => (drive.alias === JOURNAL_DRIVE.alias ? copyHeader(['jrnl_txt', 'jrnl_img0', 'jrnl_img2']) : null));
        mockGetHeader.mockImplementation(async (_c, drive) => (drive.alias === JOURNAL_PRIVATE_DRIVE.alias ? zkHeader(['jrnl_txt', 'jrnl_img0', 'jrnl_img1']) : null));

        await zkNotes().updateNote(NOTE_ID, ZK_FILE, 'zk-v1', meta({ isPublic: true }), undefined, undefined, blobWithImage(ZK_FILE));

        expect(mockUpload).not.toHaveBeenCalled();
        const copy = patches()[1];
        expect(copy.fileId).toBe(COPY_FILE);
        expect(copy.keys).toEqual(['jrnl_txt', 'jrnl_img1']);
        expect(copy.toDelete).toEqual(['jrnl_img2']);
    });

    it('is written when the note is made public, and the note itself only flagged', async () => {
        mockGetPayload.mockImplementation(async (_c, _d, _f, key) => ({ bytes: key === 'jrnl_txt' ? blobWithImage(ZK_FILE) : new Uint8Array([7]), contentType: 'image/png' }));

        await zkNotes().makeNotePublic(NOTE_ID, ZK_FILE);

        const [flag, copy] = patches();
        expect(flag.drive).toEqual(JOURNAL_PRIVATE_DRIVE);
        expect(flag.keys).toEqual([]);
        expect(JSON.parse(flag.metadata.appData.content).isPublic).toBe(true);
        expect(uploads().map((u) => u.drive)).toEqual([JOURNAL_DRIVE]);
        expect(copy.drive).toEqual(JOURNAL_DRIVE);
        expect(copy.metadata.isEncrypted).toBe(false);
    });

    it('is deleted when the note is made private', async () => {
        mockGetByUid.mockImplementation(async (_c, drive) => (drive.alias === JOURNAL_DRIVE.alias ? copyHeader([]) : null));

        await zkNotes().makeNotePrivate(NOTE_ID, ZK_FILE);

        expect(JSON.parse(patches()[0].metadata.appData.content).isPublic).toBe(false);
        expect(patches()[0].drive).toEqual(JOURNAL_PRIVATE_DRIVE);
        expect(mockDelete).toHaveBeenCalledWith(client, JOURNAL_DRIVE, COPY_FILE);
    });

    it('is deleted with the note, first, so a retry after it failed still finds the note', async () => {
        mockGetByUid.mockImplementation(async (_c, drive) => (drive.alias === JOURNAL_DRIVE.alias ? copyHeader([]) : null));

        await zkNotes().deleteNote(ZK_FILE, NOTE_ID);

        expect(mockDelete.mock.calls.map(([, drive, fileId]) => [drive, fileId])).toEqual([
            [JOURNAL_DRIVE, COPY_FILE],
            [JOURNAL_PRIVATE_DRIVE, ZK_FILE],
        ]);
    });

    it('is marked by its dataType, so no pull takes it for a note', async () => {
        await zkNotes().createNote(NOTE_ID, meta({ isPublic: true }), blobWithImage(ZK_FILE));

        const copy = uploads().find((u) => u.drive.alias === JOURNAL_DRIVE.alias);
        expect(copy?.metadata.appData.dataType).toBe(PUBLIC_COPY_DATA_TYPE);
        expect(uploads().find((u) => u.drive.alias === JOURNAL_PRIVATE_DRIVE.alias)?.metadata.appData.dataType).toBe(JOURNAL_DATA_TYPE);
    });

    it('failing to update leaves the note saved', async () => {
        mockGetByUid.mockRejectedValue(new Error('offline'));
        const keyHeader = zkHeader([]).sharedSecretEncryptedKeyHeader;

        const result = await zkNotes().updateNote(NOTE_ID, ZK_FILE, 'zk-v1', meta({ isPublic: true }), undefined, undefined, new Uint8Array([1]), keyHeader as never);

        expect(result.versionTag).toBe('patched-v');
    });
});

describe('retargetAttachments', () => {
    it('points image and cover srcs of one file at another, leaving other files alone', () => {
        const doc = new Y.Doc();
        Y.applyUpdate(doc, blobWithImage('a'));
        const other = new Y.XmlElement('image');
        other.setAttribute('src', 'attachment://b/jrnl_img5');
        doc.getXmlFragment('prosemirror').insert(1, [other]);

        const out = new Y.Doc();
        Y.applyUpdate(out, retargetAttachments(Y.encodeStateAsUpdate(doc), 'a', 'c'));
        expect(out.getXmlFragment('prosemirror').toArray().map((n) => (n as Y.XmlElement).getAttribute('src'))).toEqual([
            'attachment://c/jrnl_img0',
            'attachment://b/jrnl_img5',
        ]);
        expect(getCover(out)?.src).toBe('attachment://c/jrnl_img1');
    });
});

describe('copying a note of the journal drive to the zero-knowledge drive (#1541)', () => {
    const OLD_FILE = 'old-file';
    const CONTENT = JSON.stringify({ title: 'Diary', tags: ['health'], isPinned: true });
    const KEY_HEADER = zkHeader([]).sharedSecretEncryptedKeyHeader;
    const IMAGES = ['jrnl_img0', 'jrnl_img1'];
    const journalNote = () => ({
        fileId: OLD_FILE,
        fileMetadata: {
            versionTag: 'old-v1',
            isEncrypted: true,
            created: 1,
            updated: 5,
            appData: { uniqueId: NOTE_ID, groupId: 'folder-1', userDate: 123, archivalStatus: 2, tags: ['tag-id'], content: CONTENT },
            payloads: [
                { key: 'jrnl_txt', contentType: 'application/octet-stream', lastModified: 5, thumbnails: [] },
                ...IMAGES.map((key) => ({ key, contentType: 'image/png', lastModified: 3, thumbnails: [{ pixelWidth: 20, pixelHeight: 20, contentType: 'image/webp' }] })),
            ],
        },
    });
    const copyHeaderWith = (keys: string[]) => ({
        fileId: ZK_FILE,
        fileMetadata: { versionTag: 'zk-v1', updated: 9, appData: { uniqueId: NOTE_ID, content: CONTENT }, payloads: keys.map((key) => ({ key })) },
        sharedSecretEncryptedKeyHeader: KEY_HEADER,
    });
    // The Yjs content the patch wrote, which the drive gives back
    let written: Uint8Array | undefined;
    const copy = () => zkNotes().copyNoteFrom(new NotesDriveProvider(client), journalNote() as never);
    const srcsOf = (blob: Uint8Array) => {
        const doc = new Y.Doc();
        Y.applyUpdate(doc, blob);
        return [...doc.getXmlFragment('prosemirror').toArray().map((n) => (n as Y.XmlElement).getAttribute('src')), getCover(doc)?.src];
    };

    beforeEach(() => {
        written = undefined;
        mockPatch.mockImplementation(async (_c, _k, _i, _m, payloads: Array<{ key: string; payload: Blob }>) => {
            const content = payloads.find((p) => p.key === 'jrnl_txt');
            if (content) written = new Uint8Array(await content.payload.arrayBuffer());
            return { newVersionTag: 'patched-v' };
        });
        mockGetHeader.mockImplementation(async (_c, drive) =>
            drive.alias === JOURNAL_PRIVATE_DRIVE.alias ? copyHeaderWith(written ? ['jrnl_txt', ...IMAGES] : []) : null,
        );
        mockGetPayload.mockImplementation(async (_c, drive, _f, key) => {
            if (key !== 'jrnl_txt') return { bytes: new Uint8Array([7]) };
            if (drive.alias === JOURNAL_PRIVATE_DRIVE.alias) return written && { bytes: written };
            return { bytes: blobWithImage(OLD_FILE) };
        });
        mockGetThumb.mockResolvedValue({ bytes: new Uint8Array([8]) });
    });

    it('writes it encrypted and Owner only under a new key, with its content, folder, date and trash state, and no tag ids', async () => {
        expect(await copy()).toBe(ZK_FILE);

        expect(uploads()).toHaveLength(1);
        const [{ drive, metadata }] = uploads();
        expect(drive).toEqual(JOURNAL_PRIVATE_DRIVE);
        expect(metadata.isEncrypted).toBe(true);
        expect(mockUpload.mock.calls[0][5]).toBe(true);
        expect(metadata.accessControlList).toEqual({ requiredSecurityGroup: SecurityGroupType.Owner });
        expect(metadata.appData).toMatchObject({ uniqueId: NOTE_ID, groupId: 'folder-1', userDate: 123, archivalStatus: 2, content: CONTENT, dataType: JOURNAL_DATA_TYPE });
        expect(metadata.appData.tags).toBeUndefined();
        expect(mockDelete).not.toHaveBeenCalled();
    });

    it('fills the copy with the images and the Yjs content, whose image srcs name the copy', async () => {
        await copy();

        const [patch] = patches();
        expect(patch.drive).toEqual(JOURNAL_PRIVATE_DRIVE);
        expect(patch.fileId).toBe(ZK_FILE);
        expect(patch.keyHeader).toBe(KEY_HEADER);
        expect(patch.keys).toEqual(['jrnl_txt', ...IMAGES]);
        expect(mockPatch.mock.calls[0][5]).toHaveLength(2);
        expect(srcsOf(written!)).toEqual([`attachment://${ZK_FILE}/jrnl_img0`, `attachment://${ZK_FILE}/jrnl_img1`]);
    });

    it('throws when the copy read back does not match the note', async () => {
        mockGetPayload.mockImplementation(async (_c, drive, _f, key) => ({
            bytes: key === 'jrnl_txt' && drive.alias === JOURNAL_DRIVE.alias ? blobWithImage(OLD_FILE) : new Uint8Array([7]),
        }));

        await expect(copy()).rejects.toThrow("doesn't match");
    });

    it('finishes a copy left by an earlier try or another device, without a second file or the images it already has', async () => {
        mockGetByUid.mockImplementation(async (_c, drive) => (drive.alias === JOURNAL_PRIVATE_DRIVE.alias ? copyHeaderWith([...IMAGES, 'jrnl_img9']) : null));

        expect(await copy()).toBe(ZK_FILE);

        expect(mockUpload).not.toHaveBeenCalled();
        const [patch] = patches();
        expect(patch.keys).toEqual(['jrnl_txt']);
        expect(patch.toDelete).toEqual(['jrnl_img9']);
        expect(mockGetPayload.mock.calls.filter(([, drive, , key]) => drive.alias === JOURNAL_DRIVE.alias && key !== 'jrnl_txt')).toEqual([]);
    });
});

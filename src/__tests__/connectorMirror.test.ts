/**
 * #1543: the app's pass over the connector drive, over the real PGlite schema and a fake drive.
 * Locked notes never get there, an ungrant deletes the copy, agents' edits merge back (read-only
 * copies' are dropped), share requests run only for notes on the drive, and access requests
 * grant nothing.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import * as Y from 'yjs';
import { createTestDatabase, closeTestDatabase, resetTestDatabase } from './testDb';

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
import { setTestDb } from './pgliteMock';
import {
    getDocumentUpdates,
    getPendingImageUploads,
    getSearchIndexEntry,
    getSyncRecord,
    saveDocumentUpdate,
    updateImageUploadStatus,
    upsertFolder,
    upsertSearchIndex,
    upsertSyncRecord,
} from '@/lib/db/queries';
import { appendMarkdown, toMarkdown } from '@/lib/agent/editEngine';
import { agentFields, EMPTY_INDEX, EMPTY_STATE, MALFORMED_SHARE, parseIndex, type AgentRequest, type ConnectorIndex, type MirrorState } from '@/lib/agent/connector';
import { coalesced, createConnectorStore, MAX_ACCESS_REQUESTS, MAX_SHARES_PER_PASS, REQUEST_TTL_MS, MERGE_ERROR, onConnectorPassRequest, requestConnectorPass, runConnectorPass, type ConnectorActions, type ConnectorCopy, type ConnectorStore } from '@/lib/agent/connectorMirror';
import { getCoverFromBlob, setCover } from '@/lib/editor/cover';
import { NotesDriveProvider } from '@/lib/homebase/NotesDriveProvider';
import { updateImageReference } from '@/lib/homebase/sync/imageUploads';
import type { DotYouClient } from '@homebase-id/js-lib/core';
import { READ_TERM_MS, type AgentGrants } from '@/lib/agent/grants';
import type { StoredRequest } from '@/lib/homebase/ConnectorDriveProvider';
import type { DocumentMetadata } from '@/types';

const HOST = 'frodo.dotyou.cloud';
const WORK = '10000000-0000-0000-0000-000000000001';
const VAULT = '10000000-0000-0000-0000-000000000002';
const OTHER = '10000000-0000-0000-0000-000000000003';
const NOTE = '30000000-0000-0000-0000-000000000001';
const LOCKED = '30000000-0000-0000-0000-000000000002';
const MADE = '30000000-0000-0000-0000-000000000003';
const MADE_TWO = '30000000-0000-0000-0000-000000000004';
const BLOG = '10000000-0000-0000-0000-000000000004';

const grants = (extra: Partial<AgentGrants> = {}): AgentGrants => ({ version: 1, folders: { [WORK]: 'write', [VAULT]: 'write' }, notes: {}, ...extra });

const metadataOf = (title: string, folderId: string, extra: Partial<DocumentMetadata> = {}): DocumentMetadata => ({
    title,
    folderId,
    tags: [],
    timestamps: { created: '2026-12-01T00:00:00.000Z', modified: '2026-12-01T00:00:00.000Z' },
    excludeFromAI: false,
    ...extra,
});

async function addNote(id: string, title: string, folderId: string, extra: Partial<DocumentMetadata> = {}) {
    await upsertSearchIndex({ docId: id, title, plainTextContent: title, metadata: metadataOf(title, folderId, extra) });
    const doc = new Y.Doc();
    appendMarkdown(doc, `${title} body`);
    await saveDocumentUpdate(id, Y.encodeStateAsUpdate(doc));
    await upsertSyncRecord({ localId: id, entityType: 'note', syncStatus: 'synced', remoteFileId: `file-${id}`, versionTag: 'v1' });
}

async function setMetadata(id: string, extra: Partial<DocumentMetadata>) {
    const entry = (await getSearchIndexEntry(id))!;
    await upsertSearchIndex({ ...entry, metadata: { ...entry.metadata, ...extra } });
}

const localMarkdown = async (id: string) => {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, Y.mergeUpdates(await getDocumentUpdates(id)));
    return toMarkdown(doc);
};

/** The connector drive in memory. */
function fakeDrive() {
    let index: ConnectorIndex = EMPTY_INDEX;
    let state: MirrorState = EMPTY_STATE;
    let invalid: string[] = [];
    let tag = 0;
    const copies = new Map<string, { copy: ConnectorCopy; blob: Uint8Array }>();
    const images = new Map<string, Blob>();
    let requests: StoredRequest[] = [];
    const written: string[] = [];

    const store: ConnectorStore = {
        loadState: async () => ({ state, fileId: 'state-file', versionTag: 'sv' }),
        saveState: async (next) => void (state = next),
        loadIndex: async () => ({ index, fileId: 'index-file', versionTag: 'iv' }),
        saveIndex: async (next) => void (index = next),
        listCopies: async () => [...copies.values()].map((c) => c.copy),
        readCopy: async (copy) => copies.get(copy.id)?.blob ?? null,
        readImage: async (_copy, key) => images.get(key) ?? null,
        writeCopy: async (id, _record, metadata, yjs) => {
            const versionTag = `c${++tag}`;
            const copy = { id, fileId: `copy-${id}`, versionTag, payloads: { jrnl_txt: tag }, updated: Date.now(), metadata: { ...agentFields(metadata), lastEditedBy: metadata.lastEditedBy } };
            copies.set(id, { copy, blob: yjs });
            written.push(id);
            return versionTag;
        },
        deleteCopy: async (fileId) => {
            for (const [id, { copy }] of copies) if (copy.fileId === fileId) copies.delete(id);
        },
        listRequests: async <K extends AgentRequest['kind']>(kind: K) => ({
            requests: requests.filter((r) => r.request.kind === kind) as unknown as StoredRequest<K>[],
            invalid: kind === 'share' ? invalid : [],
        }),
        deleteRequest: async (fileId) => {
            requests = requests.filter((r) => r.fileId !== fileId);
            invalid = invalid.filter((id) => id !== fileId);
        },
    };

    /** What an agent's write over the MCP leaves: a new copy version with `edit` made to its content and `fields` set. */
    function agentEdit(id: string, edit: (doc: Y.Doc) => void, fields: Partial<ConnectorCopy['metadata']> = {}) {
        const current = copies.get(id);
        const doc = new Y.Doc();
        if (current) Y.applyUpdate(doc, current.blob);
        edit(doc);
        const base = current?.copy ?? { id, fileId: `copy-${id}`, versionTag: '', payloads: {}, updated: 0, metadata: { title: '', tags: [], folderId: WORK, archivalStatus: 0 } };
        copies.set(id, {
            copy: { ...base, versionTag: `agent-${++tag}`, payloads: { ...base.payloads, jrnl_txt: tag }, updated: Date.now(), metadata: { ...base.metadata, ...fields, lastEditedBy: 'agent:claude-ai' } },
            blob: Y.encodeStateAsUpdate(doc),
        });
    }
    const agentWrite = (id: string, markdown: string, fields: Partial<ConnectorCopy['metadata']> = {}) => agentEdit(id, (doc) => appendMarkdown(doc, markdown), fields);

    return {
        store,
        copies,
        images,
        written,
        agentEdit,
        agentWrite,
        index: () => index,
        state: () => state,
        /** What an agent with Write on the connector drive can do to the index. */
        forgeIndex: (forged: ConnectorIndex) => void (index = forged),
        requests: () => requests,
        invalid: () => invalid,
        addInvalid: (fileId: string) => void (invalid = [...invalid, fileId]),
        addRequest: (request: AgentRequest, created = Date.now()) => void (requests = [...requests, { fileId: `req-${++tag}`, created, request }]),
    };
}

const fakeActions = (): ConnectorActions & { [K in keyof ConnectorActions]: ReturnType<typeof vi.fn> } => ({
    moveNote: vi.fn(async () => undefined),
    trashNote: vi.fn(async () => undefined),
    share: vi.fn(async () => undefined),
    noteOnServer: vi.fn(async () => false),
    isNotesFeedPost: vi.fn(async () => false),
});

beforeAll(async () => setTestDb(await createTestDatabase()));
afterAll(async () => closeTestDatabase());
afterEach(() => vi.restoreAllMocks());
beforeEach(async () => {
    await resetTestDatabase();
    await upsertFolder(WORK, 'Work');
    await upsertFolder(VAULT, 'Vault', false, true);
    await upsertFolder(OTHER, 'Other');
    await upsertFolder(BLOG, 'Blog', true);
});

describe('connector pass: what the drive holds', () => {
    it('copies a granted note and indexes it, never a locked note or a note in a locked folder', async () => {
        await addNote(NOTE, 'Plans', WORK);
        await addNote(LOCKED, 'Diary', WORK, { locked: true });
        await addNote(MADE, 'In the vault', VAULT);
        const drive = fakeDrive();

        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);

        expect([...drive.copies.keys()]).toEqual([NOTE]);
        expect(Object.keys(drive.index().notes)).toEqual([NOTE]);
        expect(drive.index().notes[NOTE]).toEqual({ access: 'write', fileId: `file-${NOTE}`, onJournalDrive: true });
        expect(drive.state().notes[NOTE]).toMatchObject({ access: 'write', fileId: `file-${NOTE}`, source: 'v1' });
        // The locked folder isn't listed either
        expect(drive.index().folders.map((f) => f.id)).toEqual([WORK]);
    });

    it('stops saying a note is on the journal drive once it moved to the private one (#1656)', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.index().notes[NOTE].onJournalDrive).toBe(true);

        await upsertSyncRecord({ localId: NOTE, entityType: 'note', syncStatus: 'synced', remoteFileId: 'zk-file', versionTag: 'z1', zkDrive: true });
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.index().notes[NOTE]).toEqual({ access: 'write', fileId: 'zk-file' });
    });

    it('tells the MCP whether private notes are on (#1664)', async () => {
        const drive = fakeDrive();
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.index().privateNotes).toBe(false);
        expect(parseIndex(drive.index()).privateNotes).toBe(false);
        expect(parseIndex({ version: 1, folders: [], notes: {} })).not.toHaveProperty('privateNotes');
    });

    it('keeps a locked note off the drive as it moves into and out of a granted folder', async () => {
        await addNote(LOCKED, 'Diary', OTHER, { locked: true });
        const drive = fakeDrive();

        await setMetadata(LOCKED, { folderId: WORK });
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.copies.size).toBe(0);

        await setMetadata(LOCKED, { folderId: OTHER });
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.copies.size).toBe(0);
        expect(drive.written).toEqual([]);
    });

    it('deletes the copy once the note is locked, or moved into a locked folder', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.copies.has(NOTE)).toBe(true);

        await setMetadata(NOTE, { folderId: VAULT });
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.copies.has(NOTE)).toBe(false);

        await setMetadata(NOTE, { folderId: WORK });
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.copies.has(NOTE)).toBe(true);

        await setMetadata(NOTE, { locked: true });
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.copies.has(NOTE)).toBe(false);
        expect(drive.index().notes).toEqual({});
    });

    it('deletes the copy when the note or its folder is ungranted', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.copies.has(NOTE)).toBe(true);

        await runConnectorPass(drive.store, fakeActions(), grants({ notes: { [NOTE]: 'none' } }), HOST);
        expect(drive.copies.has(NOTE)).toBe(false);
        expect(drive.index().notes).toEqual({});

        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        await runConnectorPass(drive.store, fakeActions(), { version: 1, folders: {}, notes: {} }, HOST);
        expect(drive.copies.size).toBe(0);
        expect(drive.index().folders).toEqual([]);
    });

    it('copies a changed original again, and leaves a current copy alone', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.written).toEqual([NOTE]);

        await upsertSyncRecord({ localId: NOTE, entityType: 'note', syncStatus: 'synced', remoteFileId: `file-${NOTE}`, versionTag: 'v2' });
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.written).toEqual([NOTE, NOTE]);
        expect(drive.state().notes[NOTE].source).toBe('v2');
    });
});

describe("connector pass: agents' writes", () => {
    it("merges an agent's edit to a Read+write copy into the note, with its title", async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        await runConnectorPass(drive.store, actions, grants(), HOST);

        drive.agentWrite(NOTE, 'Added by the agent', { title: 'Better plans' });
        const { changed } = await runConnectorPass(drive.store, actions, grants(), HOST);

        expect(changed).toBe(true);
        expect(await localMarkdown(NOTE)).toContain('Added by the agent');
        expect(await localMarkdown(NOTE)).toContain('Plans body');
        const entry = await getSearchIndexEntry(NOTE);
        expect(entry?.metadata).toMatchObject({ title: 'Better plans', lastEditedBy: 'agent:claude-ai' });
        expect((await getSyncRecord(NOTE))?.syncStatus).toBe('pending');
        expect(actions.moveNote).not.toHaveBeenCalled();
    });

    it("dates the merged note at the agent's edit, so the note list shows it as the latest (#1599)", async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        await runConnectorPass(drive.store, actions, grants(), HOST);

        drive.agentWrite(NOTE, 'Added by the agent');
        const edited = new Date(drive.copies.get(NOTE)!.copy.updated).toISOString();
        await runConnectorPass(drive.store, actions, grants(), HOST);

        expect((await getSearchIndexEntry(NOTE))?.metadata.timestamps).toEqual({ created: '2026-12-01T00:00:00.000Z', modified: edited });
    });

    it("moves and trashes as the agent asked, but only into a folder it can see", async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        await runConnectorPass(drive.store, actions, grants({ folders: { [WORK]: 'write', [OTHER]: 'read' } }), HOST);

        drive.agentWrite(NOTE, 'Move me', { folderId: VAULT });
        await runConnectorPass(drive.store, actions, grants({ folders: { [WORK]: 'write', [OTHER]: 'read' } }), HOST);
        expect(actions.moveNote).not.toHaveBeenCalled();

        drive.agentWrite(NOTE, 'Bin me', { folderId: OTHER, archivalStatus: 2 });
        await runConnectorPass(drive.store, actions, grants({ folders: { [WORK]: 'write', [OTHER]: 'read' } }), HOST);
        expect(actions.moveNote).toHaveBeenCalledWith(NOTE, OTHER);
        expect(actions.trashNote).toHaveBeenCalledWith(NOTE);
    });

    it('drops an edit to a read-only copy and writes the copy again', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const readOnly = grants({ notes: { [NOTE]: 'read' } });
        await runConnectorPass(drive.store, fakeActions(), readOnly, HOST);
        expect(drive.index().notes[NOTE].access).toBe('read');
        const before = await getDocumentUpdates(NOTE);

        drive.agentWrite(NOTE, 'Sneaky edit', { title: 'Renamed' });
        const { changed } = await runConnectorPass(drive.store, fakeActions(), readOnly, HOST);

        expect(changed).toBe(false);
        expect(await getDocumentUpdates(NOTE)).toEqual(before);
        expect((await getSearchIndexEntry(NOTE))?.title).toBe('Plans');
        // The copy is the note again
        expect(drive.written).toEqual([NOTE, NOTE]);
        expect(drive.copies.get(NOTE)?.copy.metadata.title).toBe('Plans');
    });

    it("keeps an agent's edit that couldn't be merged: the copy stays, is marked, and the next pass merges it", async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        const copied = drive.state().notes[NOTE];

        drive.agentWrite(NOTE, 'Added by the agent');
        const agentCopy = drive.copies.get(NOTE)!;
        const readCopy = drive.store.readCopy;
        drive.store.readCopy = async () => {
            throw new Error('network down');
        };
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);

        // Not written over with the original, and the index still holds the old copy's tag so the next pass retries
        expect(drive.copies.get(NOTE)).toBe(agentCopy);
        expect(drive.written).toEqual([NOTE]);
        expect(drive.state().notes[NOTE]).toEqual({ ...copied, mergeError: MERGE_ERROR });
        expect(drive.index().notes[NOTE]).toEqual({ access: 'write', fileId: `file-${NOTE}`, onJournalDrive: true, mergeError: MERGE_ERROR });

        drive.store.readCopy = readCopy;
        const { changed } = await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(changed).toBe(true);
        expect(await localMarkdown(NOTE)).toContain('Added by the agent');
        expect(drive.index().notes[NOTE].mergeError).toBeUndefined();
    });

    it("keeps a note an agent made on the drive when taking it in fails", async () => {
        const drive = fakeDrive();
        drive.agentWrite(MADE, 'Made here', { title: 'Agent note' });
        drive.store.readCopy = async () => {
            throw new Error('network down');
        };
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);

        expect(drive.copies.has(MADE)).toBe(true);
        expect(await getSearchIndexEntry(MADE)).toBeNull();
    });

    it('takes in a note an agent made in a Read+write folder as a real note, with its images', async () => {
        const drive = fakeDrive();
        drive.images.set('jrnl_img0', new Blob([new Uint8Array([1, 2, 3])], { type: 'image/png' }));
        drive.agentWrite(MADE, 'Made here', { title: 'Agent note' });
        const doc = new Y.Doc();
        Y.applyUpdate(doc, drive.copies.get(MADE)!.blob);
        const image = new Y.XmlElement('image');
        image.setAttribute('src', `attachment://copy-${MADE}/jrnl_img0`);
        doc.getXmlFragment('prosemirror').push([image]);
        drive.copies.get(MADE)!.blob = Y.encodeStateAsUpdate(doc);

        const { changed } = await runConnectorPass(drive.store, fakeActions(), grants(), HOST);

        expect(changed).toBe(true);
        expect((await getSearchIndexEntry(MADE))?.metadata).toMatchObject({ title: 'Agent note', folderId: WORK, lastEditedBy: 'agent:claude-ai' });
        expect((await getSyncRecord(MADE))?.syncStatus).toBe('pending');
        expect(await localMarkdown(MADE)).toContain('Made here');
        const [pending] = await getPendingImageUploads(MADE);
        expect(pending?.contentType).toBe('image/png');
        // Its copy stays until the note is on the server and copied over it
        expect(drive.copies.has(MADE)).toBe(true);
    });

    it('keeps a note an agent made in a public folder private until the owner let agents share notes', async () => {
        const drive = fakeDrive();
        const inBlog = (extra: Partial<AgentGrants> = {}) => grants({ folders: { [WORK]: 'write', [BLOG]: 'write' }, ...extra });
        drive.agentWrite(MADE, 'Made here', { folderId: BLOG });
        await runConnectorPass(drive.store, fakeActions(), inBlog(), HOST);
        expect((await getSearchIndexEntry(MADE))?.metadata).toMatchObject({ folderId: BLOG });
        expect((await getSearchIndexEntry(MADE))?.metadata.isPublic).toBeFalsy();

        drive.agentWrite(MADE_TWO, 'Made with the toggle on', { folderId: BLOG });
        await runConnectorPass(drive.store, fakeActions(), inBlog({ allowShareRequests: true }), HOST);
        expect((await getSearchIndexEntry(MADE_TWO))?.metadata).toMatchObject({ isPublic: true });
    });

    it('takes in no note an agent made in a read-only or locked folder', async () => {
        const drive = fakeDrive();
        drive.agentWrite(MADE, 'Made here', { folderId: VAULT });
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(await getSearchIndexEntry(MADE)).toBeNull();

        drive.agentWrite(MADE, 'Again', { folderId: OTHER });
        await runConnectorPass(drive.store, fakeActions(), grants({ folders: { [OTHER]: 'read' } }), HOST);
        expect(await getSearchIndexEntry(MADE)).toBeNull();
    });
});

describe("connector pass: an agent's edits after the first take-in (#1580)", () => {
    /**
     * The app's own reads of `drive`'s copies, through the browser's cache: Homebase serves payloads
     * with a year-long max-age, so a URL is answered as it was first fetched (#451).
     */
    function browserReads(drive: ReturnType<typeof fakeDrive>): ConnectorStore {
        const cache = new Map<string, unknown>();
        const fetched = <T,>(url: string, read: () => T): T => {
            if (!cache.has(url)) cache.set(url, read());
            return cache.get(url) as T;
        };
        const blobOf = (fileId: string) => [...drive.copies.values()].find((c) => c.copy.fileId === fileId)?.blob ?? null;
        vi.spyOn(NotesDriveProvider.prototype, 'getNotePayload').mockImplementation(async (fileId, _author, lastModified) =>
            fetched(`${fileId}/jrnl_txt?${lastModified}`, () => blobOf(fileId))
        );
        vi.spyOn(NotesDriveProvider.prototype, 'readPayloadBlob').mockImplementation(async (fileId, key, _header, lastModified) =>
            fetched(`${fileId}/${key}?${lastModified}`, () => drive.images.get(key) ?? null)
        );
        const app = createConnectorStore({} as DotYouClient);
        return { ...drive.store, readCopy: app.readCopy, readImage: app.readImage };
    }

    /** An image the agent uploaded to the copy, as `attachment://<copy>/<key>`. */
    function agentImage(drive: ReturnType<typeof fakeDrive>, key: string, byte: number, id = MADE): string {
        const { copy } = drive.copies.get(id)!;
        drive.images.set(key, new Blob([new Uint8Array([byte])], { type: 'image/png' }));
        copy.payloads[key] = byte;
        return `attachment://${copy.fileId}/${key}`;
    }

    const imageNode = (src: string) => {
        const image = new Y.XmlElement('image');
        image.setAttribute('src', src);
        return image;
    };

    const docOf = (blob: Uint8Array) => {
        const doc = new Y.Doc();
        Y.applyUpdate(doc, blob);
        return doc;
    };

    /** The body images of `blob`: their srcs, and whether each waits to be uploaded. */
    const images = (blob: Uint8Array) =>
        docOf(blob)
            .getXmlFragment('prosemirror')
            .toArray()
            .flatMap((node) => (node instanceof Y.XmlElement && node.nodeName === 'image' ? [{ src: node.getAttribute('src'), pending: !!node.getAttribute('data-pending-id') }] : []));

    for (const zkDrive of [false, true]) {
        it(`takes in the text, image and cover an agent changed on the copy, and keeps them there (${zkDrive ? 'private' : 'journal'} drive)`, async () => {
            const drive = fakeDrive();
            const store = browserReads(drive);
            const pass = () => runConnectorPass(store, fakeActions(), grants(), HOST);

            // create_note with a body image: taken in, pushed by sync, its image uploaded to the note's file
            drive.agentWrite(MADE, 'First draft', { title: 'Agent note' });
            const firstImage = agentImage(drive, 'jrnl_img0', 1);
            drive.agentEdit(MADE, (doc) => doc.getXmlFragment('prosemirror').push([imageNode(firstImage)]));
            await pass();
            const [upload] = await getPendingImageUploads(MADE);
            await upsertSyncRecord({ localId: MADE, entityType: 'note', syncStatus: 'synced', remoteFileId: `file-${MADE}`, versionTag: 'v1', zkDrive });
            await updateImageReference(MADE, upload.id, `file-${MADE}`, 'jrnl_img3');
            await updateImageUploadStatus(upload.id, 'synced', 'jrnl_img3');
            // The copy is written from the note
            await pass();
            expect(images(drive.copies.get(MADE)!.blob)).toEqual([{ src: `attachment://file-${MADE}/jrnl_img3`, pending: false }]);

            // The agent edits the copy: adds text, replaces the image, sets a cover
            drive.agentWrite(MADE, 'Edited after the take-in');
            const newImage = agentImage(drive, 'jrnl_img7', 7);
            const cover = agentImage(drive, 'jrnl_img8', 8);
            drive.agentEdit(MADE, (doc) => {
                const body = doc.getXmlFragment('prosemirror');
                const old = body.toArray().findIndex((node) => node instanceof Y.XmlElement && node.nodeName === 'image');
                body.delete(old, 1);
                body.insert(old, [imageNode(newImage)]);
                setCover(doc, { src: cover, positionY: 50 });
            });
            const { changed } = await pass();

            expect(changed).toBe(true);
            const local = Y.mergeUpdates(await getDocumentUpdates(MADE));
            expect(toMarkdown(docOf(local))).toContain('Edited after the take-in');
            expect(images(local)).toEqual([{ src: newImage, pending: true }]);
            expect(getCoverFromBlob(local)).toMatchObject({ src: cover, pendingId: expect.any(String) });
            // Queued for sync to upload to the note's own file
            expect((await getPendingImageUploads(MADE)).map((u) => [...u.blobData])).toEqual([[7], [8]]);
            expect((await getSyncRecord(MADE))?.syncStatus).toBe('pending');

            // Sync pushes the note; the next pass copies it again, the agent's edits with it
            await upsertSyncRecord({ localId: MADE, entityType: 'note', syncStatus: 'synced', remoteFileId: `file-${MADE}`, versionTag: 'v2', zkDrive });
            await pass();
            const copy = drive.copies.get(MADE)!;
            expect(drive.state().notes[MADE]).toMatchObject({ source: 'v2', copy: copy.copy.versionTag });
            expect(toMarkdown(docOf(copy.blob))).toContain('Edited after the take-in');
            expect(images(copy.blob)).toEqual([{ src: newImage, pending: true }]);
            expect(getCoverFromBlob(copy.blob)?.src).toBe(cover);
        });
    }

    it("never takes a copy it couldn't read for one without content: the copy stays for the next pass", async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const store = browserReads(drive);
        await runConnectorPass(store, fakeActions(), grants(), HOST);

        drive.agentWrite(NOTE, 'Added by the agent');
        const agentCopy = drive.copies.get(NOTE)!;
        vi.mocked(NotesDriveProvider.prototype.getNotePayload).mockResolvedValueOnce(null);
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await runConnectorPass(store, fakeActions(), grants(), HOST);

        expect(drive.copies.get(NOTE)).toBe(agentCopy);
        expect(drive.state().notes[NOTE].mergeError).toBe(MERGE_ERROR);
        await runConnectorPass(store, fakeActions(), grants(), HOST);
        expect(await localMarkdown(NOTE)).toContain('Added by the agent');
    });

    for (const where of ['image', 'cover'] as const) {
        it(`never takes an agent's ${where} it couldn't read for none: the copy stays for the next pass`, async () => {
            await addNote(NOTE, 'Plans', WORK);
            const drive = fakeDrive();
            const store = browserReads(drive);
            await runConnectorPass(store, fakeActions(), grants(), HOST);

            const src = agentImage(drive, 'jrnl_img7', 7, NOTE);
            drive.agentEdit(NOTE, (doc) => (where === 'image' ? doc.getXmlFragment('prosemirror').push([imageNode(src)]) : setCover(doc, { src, positionY: 50 })));
            const agentCopy = drive.copies.get(NOTE)!;
            vi.mocked(NotesDriveProvider.prototype.readPayloadBlob).mockResolvedValueOnce(null);
            vi.spyOn(console, 'error').mockImplementation(() => {});
            await runConnectorPass(store, fakeActions(), grants(), HOST);

            expect(drive.copies.get(NOTE)).toBe(agentCopy);
            expect(drive.state().notes[NOTE].mergeError).toBe(MERGE_ERROR);
            expect(await getPendingImageUploads(NOTE)).toEqual([]);
            await runConnectorPass(store, fakeActions(), grants(), HOST);
            expect((await getPendingImageUploads(NOTE)).map((u) => [...u.blobData])).toEqual([[7]]);
        });
    }

    it('takes a copy whose header lists no content for one without content, and merges its fields', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const store = browserReads(drive);
        await runConnectorPass(store, fakeActions(), grants(), HOST);
        drive.agentWrite(NOTE, 'Unread', { title: 'Renamed' });
        drive.copies.get(NOTE)!.copy.payloads = {};
        vi.mocked(NotesDriveProvider.prototype.getNotePayload).mockClear();

        await runConnectorPass(store, fakeActions(), grants(), HOST);

        expect(NotesDriveProvider.prototype.getNotePayload).not.toHaveBeenCalled();
        expect(drive.state().notes[NOTE].mergeError).toBeUndefined();
        expect((await getSearchIndexEntry(NOTE))?.title).toBe('Renamed');
        expect(await localMarkdown(NOTE)).not.toContain('Unread');
    });
});

describe('connector pass: read access limits (#1559)', () => {
    it('deletes every copy once the term has ended, and copies again on renewal', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const now = Date.now();
        await runConnectorPass(drive.store, fakeActions(), grants({ readUntil: now + READ_TERM_MS }), HOST, now);
        expect(drive.copies.has(NOTE)).toBe(true);

        // Renewed: the copy stays, untouched
        drive.written.length = 0;
        await runConnectorPass(drive.store, fakeActions(), grants({ readUntil: now + 2 * READ_TERM_MS }), HOST, now + READ_TERM_MS - 1);
        expect(drive.copies.has(NOTE)).toBe(true);
        expect(drive.written).toEqual([]);

        // Expired
        await runConnectorPass(drive.store, fakeActions(), grants({ readUntil: now + READ_TERM_MS }), HOST, now + READ_TERM_MS);
        expect(drive.copies.size).toBe(0);
        expect(drive.state().notes).toEqual({});
        expect(drive.index().notes).toEqual({});

        // Renewed after: copied again
        await runConnectorPass(drive.store, fakeActions(), grants({ readUntil: now + 3 * READ_TERM_MS }), HOST, now + READ_TERM_MS);
        expect(drive.copies.has(NOTE)).toBe(true);
    });

    it('empties the drive at once when read access is turned off, and still takes in what agents made', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);
        expect(drive.copies.size).toBe(1);

        drive.agentWrite(MADE, 'agent note');
        await runConnectorPass(drive.store, fakeActions(), grants({ readUntil: 0 }), HOST);
        expect(drive.copies.size).toBe(0);
        // The note the agent made is a real note now, not lost with the copies
        expect((await getSearchIndexEntry(MADE))?.docId).toBe(MADE);
    });
});

describe('connector pass: requests', () => {
    const share = { access: 'public' as const, by: 'agent:claude-ai', at: 1 };

    it('carries out a share request for a Read+write note on the drive, then drops it', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        await runConnectorPass(drive.store, actions, grants({ allowShareRequests: true }), HOST);

        drive.addRequest({ kind: 'share', noteId: NOTE, share });
        await runConnectorPass(drive.store, actions, grants({ allowShareRequests: true }), HOST);

        expect(actions.share).toHaveBeenCalledWith(NOTE, share);
        expect(drive.requests()).toEqual([]);
    });

    it('refuses a share request for a note that is not on the drive, and marks why', async () => {
        await addNote(LOCKED, 'Diary', WORK, { locked: true });
        await addNote(NOTE, 'Elsewhere', OTHER);
        const drive = fakeDrive();
        const actions = fakeActions();
        drive.addRequest({ kind: 'share', noteId: LOCKED, share });
        drive.addRequest({ kind: 'share', noteId: NOTE, share });

        await runConnectorPass(drive.store, actions, grants({ allowShareRequests: true }), HOST);

        expect(actions.share).not.toHaveBeenCalled();
        // Deleted, the refusal kept in the index for get_sharing
        expect(drive.requests()).toEqual([]);
        expect(drive.index().refused).toEqual({
            [LOCKED]: { share, reason: 'Agents have no access to this note.', at: expect.any(Number) },
            [NOTE]: { share, reason: 'Agents have no access to this note.', at: expect.any(Number) },
        });
    });

    it('refuses a share request without the opt-in or on a read-only copy', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        await runConnectorPass(drive.store, actions, grants(), HOST);
        drive.addRequest({ kind: 'share', noteId: NOTE, share });

        await runConnectorPass(drive.store, actions, grants(), HOST);
        expect(drive.index().refused?.[NOTE]?.reason).toContain('Let agents ask to share notes');

        drive.addRequest({ kind: 'share', noteId: NOTE, share });
        await runConnectorPass(drive.store, actions, grants({ allowShareRequests: true, notes: { [NOTE]: 'read' } }), HOST);
        expect(drive.index().refused?.[NOTE]?.reason).toBe('The note is read-only for agents.');
        expect(drive.requests()).toEqual([]);
        expect(actions.share).not.toHaveBeenCalled();
    });

    it('grants nothing for an access request: it waits for the owner', async () => {
        const drive = fakeDrive();
        const request: AgentRequest = { kind: 'access', folder: 'Other', access: 'write', by: 'agent:claude-ai', at: 1 };
        await addNote(NOTE, 'Elsewhere', OTHER);
        drive.addRequest(request);

        const { accessRequests } = await runConnectorPass(drive.store, fakeActions(), grants(), HOST);

        expect(accessRequests.map((r) => r.request)).toEqual([request]);
        expect(drive.requests().map((r) => r.request)).toEqual([request]);
        expect(drive.copies.size).toBe(0);
        expect(drive.index().folders.map((f) => f.id)).toEqual([WORK]);
    });
});

describe('connector pass: run on arrival', () => {
    it('runs a pass for each request, never two at once, queuing exactly one more for requests during a pass', async () => {
        const finishes: (() => void)[] = [];
        const run = vi.fn(() => new Promise<void>((resolve) => finishes.push(resolve)));
        const runPass = coalesced(run);
        const unsubscribe = onConnectorPassRequest(() => void runPass());

        requestConnectorPass();
        expect(run).toHaveBeenCalledTimes(1);
        // Three agent writes land while it runs: one more pass, right after it
        requestConnectorPass();
        requestConnectorPass();
        requestConnectorPass();
        expect(run).toHaveBeenCalledTimes(1);

        finishes[0]();
        await vi.waitFor(() => expect(run).toHaveBeenCalledTimes(2));
        finishes[1]();
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(run).toHaveBeenCalledTimes(2);

        unsubscribe();
        requestConnectorPass();
        expect(run).toHaveBeenCalledTimes(2);
    });

    it('still runs the queued pass when the running one throws', async () => {
        let fail!: (err: Error) => void;
        const run = vi.fn().mockImplementationOnce(() => new Promise<void>((_, reject) => (fail = reject))).mockResolvedValue(undefined);
        const runPass = coalesced(run);
        const first = runPass();
        void runPass();
        fail(new Error('network down'));
        await expect(first).rejects.toThrow('network down');
        expect(run).toHaveBeenCalledTimes(2);
    });
});

/** Note `id`'s local doc with an image at `src`, as the owner pasted it. */
async function addImage(id: string, src: string) {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, Y.mergeUpdates(await getDocumentUpdates(id)));
    const image = new Y.XmlElement('image');
    image.setAttribute('src', src);
    doc.getXmlFragment('prosemirror').push([image]);
    await saveDocumentUpdate(id, Y.encodeStateAsUpdate(doc));
}

const imageSrcsOf = async (id: string) => {
    const doc = new Y.Doc();
    Y.applyUpdate(doc, Y.mergeUpdates(await getDocumentUpdates(id)));
    return doc.getXmlFragment('prosemirror').toArray().flatMap((n) => (n instanceof Y.XmlElement && n.nodeName === 'image' ? [n.getAttribute('src')] : []));
};

describe('connector pass: what an agent can forge (#1543 security review)', () => {
    it("never takes in an agent's note under the id of a note on the server this device hasn't pulled", async () => {
        const drive = fakeDrive();
        const actions = fakeActions();
        actions.noteOnServer.mockResolvedValue(true);
        drive.agentWrite(LOCKED, 'Overwrite the locked diary', { title: 'Diary' });

        const { changed } = await runConnectorPass(drive.store, actions, grants(), HOST);

        expect(changed).toBe(false);
        expect(actions.noteOnServer).toHaveBeenCalledWith(LOCKED);
        expect(await getSearchIndexEntry(LOCKED)).toBeNull();
        expect(await getSyncRecord(LOCKED)).toBeNull();
        expect(drive.copies.has(LOCKED)).toBe(false);
    });

    it('keeps its own record of the copies off the connector drive, and puts a forged index right', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const readOnly = grants({ notes: { [NOTE]: 'read' } });
        await runConnectorPass(drive.store, fakeActions(), readOnly, HOST);
        const published = drive.index();
        expect(published.notes[NOTE]).not.toHaveProperty('copy');
        expect(published.notes[NOTE]).not.toHaveProperty('base');

        // The agent edits its read-only copy and marks it Read+write in the index
        drive.agentWrite(NOTE, 'Sneaky edit', { title: 'Renamed' });
        drive.forgeIndex({ ...published, notes: { [NOTE]: { access: 'write', fileId: `file-${NOTE}` } } });
        await runConnectorPass(drive.store, fakeActions(), readOnly, HOST);

        expect((await getSearchIndexEntry(NOTE))?.title).toBe('Plans');
        expect(drive.copies.get(NOTE)?.copy.metadata.title).toBe('Plans');
        expect(drive.index()).toEqual(published);
    });

    it('moves a note into a folder that makes it public only once the owner let agents share notes', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        const withBlog = (extra: Partial<AgentGrants> = {}) => grants({ folders: { [WORK]: 'write', [BLOG]: 'write' }, ...extra });
        await runConnectorPass(drive.store, actions, withBlog(), HOST);

        drive.agentWrite(NOTE, 'Publish me', { folderId: BLOG });
        await runConnectorPass(drive.store, actions, withBlog(), HOST);
        expect(actions.moveNote).not.toHaveBeenCalled();

        drive.agentWrite(NOTE, 'Publish me, allowed', { folderId: BLOG });
        await runConnectorPass(drive.store, actions, withBlog({ allowShareRequests: true }), HOST);
        expect(actions.moveNote).toHaveBeenCalledWith(NOTE, BLOG);
    });

    it("takes an agent's feed post id only for a post this note published", async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        await runConnectorPass(drive.store, actions, grants(), HOST);

        drive.agentWrite(NOTE, 'Point at another post', { feedPostId: 'someone-elses-post' });
        await runConnectorPass(drive.store, actions, grants(), HOST);
        expect(actions.isNotesFeedPost).toHaveBeenCalledWith(NOTE, 'someone-elses-post');
        expect((await getSearchIndexEntry(NOTE))?.metadata.feedPostId).toBeUndefined();

        actions.isNotesFeedPost.mockResolvedValue(true);
        drive.agentWrite(NOTE, 'Published from the MCP', { feedPostId: 'its-own-post' });
        await runConnectorPass(drive.store, actions, grants(), HOST);
        expect((await getSearchIndexEntry(NOTE))?.metadata.feedPostId).toBe('its-own-post');
    });

    it("drops an image an agent pointed at another file, and keeps the owner's own", async () => {
        await addNote(NOTE, 'Plans', WORK);
        await addImage(NOTE, 'attachment://pasted-from-another-note/jrnl_img1');
        const drive = fakeDrive();
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);

        const doc = new Y.Doc();
        Y.applyUpdate(doc, drive.copies.get(NOTE)!.blob);
        const stolen = new Y.XmlElement('image');
        stolen.setAttribute('src', 'attachment://a-locked-notes-file/jrnl_img0');
        doc.getXmlFragment('prosemirror').push([stolen]);
        drive.copies.get(NOTE)!.blob = Y.encodeStateAsUpdate(doc);
        drive.agentWrite(NOTE, 'With a picture');
        await runConnectorPass(drive.store, fakeActions(), grants(), HOST);

        expect(await localMarkdown(NOTE)).toContain('With a picture');
        expect(await imageSrcsOf(NOTE)).toEqual(['attachment://pasted-from-another-note/jrnl_img1']);
    });
});

describe('connector pass: a flooded request queue (#1543 security review)', () => {
    const share = { access: 'public' as const, by: 'agent:claude-ai', at: 1 };

    it("deletes files that aren't requests and share requests older than a week", async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        await runConnectorPass(drive.store, actions, grants(), HOST);
        drive.addInvalid('junk-file');
        drive.addRequest({ kind: 'share', noteId: NOTE, share, refused: 'The note is read-only for agents.' }, Date.now() - REQUEST_TTL_MS - 1);
        drive.addRequest({ kind: 'share', noteId: NOTE, share }, Date.now() - REQUEST_TTL_MS - 1);

        await runConnectorPass(drive.store, actions, grants({ allowShareRequests: true }), HOST);

        expect(drive.invalid()).toEqual([]);
        expect(drive.requests()).toEqual([]);
        expect(actions.share).not.toHaveBeenCalled();
    });

    it('carries out at most MAX_SHARES_PER_PASS share requests a pass, and keeps MAX_ACCESS_REQUESTS access requests', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        await runConnectorPass(drive.store, actions, grants(), HOST);
        for (let i = 0; i < MAX_SHARES_PER_PASS + 5; i++) drive.addRequest({ kind: 'share', noteId: NOTE, share });
        for (let i = 0; i < MAX_ACCESS_REQUESTS + 5; i++) drive.addRequest({ kind: 'access', folder: `F${i}`, access: 'read', by: 'agent:claude-ai', at: i });

        const { accessRequests } = await runConnectorPass(drive.store, actions, grants({ allowShareRequests: true }), HOST);

        expect(actions.share).toHaveBeenCalledTimes(MAX_SHARES_PER_PASS);
        expect(accessRequests).toHaveLength(MAX_ACCESS_REQUESTS);
        expect(drive.requests().filter((r) => r.request.kind === 'share')).toHaveLength(5);
        expect(drive.requests().filter((r) => r.request.kind === 'access').map((r) => r.request.kind === 'access' && r.request.folder)).toEqual(
            Array.from({ length: MAX_ACCESS_REQUESTS }, (_, i) => `F${i}`)
        );
    });

    it('never runs a malformed share request: it is deleted at once, its refusal recorded', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        await runConnectorPass(drive.store, actions, grants(), HOST);
        drive.addRequest({ kind: 'share', noteId: NOTE, share: { ...share, access: 'people' }, refused: MALFORMED_SHARE });

        await runConnectorPass(drive.store, actions, grants({ allowShareRequests: true }), HOST);

        expect(actions.share).not.toHaveBeenCalled();
        expect(drive.requests()).toEqual([]);
        expect(drive.index().refused?.[NOTE]?.reason).toBe(MALFORMED_SHARE);
    });

    it('forgets a refusal once a later request for the note is carried out, and after a week', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        drive.addRequest({ kind: 'share', noteId: NOTE, share });
        await runConnectorPass(drive.store, actions, grants(), HOST);
        expect(drive.state().refused?.[NOTE]).toBeDefined();

        drive.addRequest({ kind: 'share', noteId: NOTE, share });
        await runConnectorPass(drive.store, actions, grants({ allowShareRequests: true }), HOST);
        expect(drive.state().refused).toBeUndefined();

        drive.addRequest({ kind: 'share', noteId: NOTE, share });
        await runConnectorPass(drive.store, actions, grants(), HOST);
        await runConnectorPass(drive.store, actions, grants(), HOST, Date.now() + REQUEST_TTL_MS + 1);
        expect(drive.index().refused).toBeUndefined();
    });

    it('lists access requests apart from share requests, so a flood of one never hides the other', async () => {
        const drive = fakeDrive();
        for (let i = 0; i < 250; i++) drive.addRequest({ kind: 'share', noteId: `junk-${i}`, share });
        const access: AgentRequest = { kind: 'access', folder: 'Other', access: 'read', by: 'agent:claude-ai', at: 1 };
        drive.addRequest(access);

        const { accessRequests } = await runConnectorPass(drive.store, fakeActions(), grants(), HOST);

        expect(accessRequests.map((r) => r.request)).toEqual([access]);
    });
});

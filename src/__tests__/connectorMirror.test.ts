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
    upsertFolder,
    upsertSearchIndex,
    upsertSyncRecord,
} from '@/lib/db/queries';
import { appendMarkdown, toMarkdown } from '@/lib/agent/editEngine';
import { agentFields, EMPTY_INDEX, type AgentRequest, type ConnectorIndex } from '@/lib/agent/connector';
import { coalesced, MERGE_ERROR, onConnectorPassRequest, requestConnectorPass, runConnectorPass, type ConnectorActions, type ConnectorCopy, type ConnectorStore } from '@/lib/agent/connectorMirror';
import type { AgentGrants } from '@/lib/agent/grants';
import type { StoredRequest } from '@/lib/homebase/ConnectorDriveProvider';
import type { DocumentMetadata } from '@/types';

const HOST = 'frodo.dotyou.cloud';
const WORK = '10000000-0000-0000-0000-000000000001';
const VAULT = '10000000-0000-0000-0000-000000000002';
const OTHER = '10000000-0000-0000-0000-000000000003';
const NOTE = '30000000-0000-0000-0000-000000000001';
const LOCKED = '30000000-0000-0000-0000-000000000002';
const MADE = '30000000-0000-0000-0000-000000000003';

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
    let tag = 0;
    const copies = new Map<string, { copy: ConnectorCopy; blob: Uint8Array }>();
    const images = new Map<string, Blob>();
    let requests: StoredRequest[] = [];
    const written: string[] = [];

    const store: ConnectorStore = {
        loadIndex: async () => ({ index, fileId: 'index-file', versionTag: 'iv' }),
        saveIndex: async (next) => void (index = next),
        listCopies: async () => [...copies.values()].map((c) => c.copy),
        readCopy: async (copy) => copies.get(copy.id)?.blob ?? null,
        readImage: async (_copy, key) => images.get(key) ?? null,
        writeCopy: async (id, _record, metadata, yjs) => {
            const versionTag = `c${++tag}`;
            copies.set(id, { copy: { id, fileId: `copy-${id}`, versionTag, metadata: { ...agentFields(metadata), lastEditedBy: metadata.lastEditedBy } }, blob: yjs });
            written.push(id);
            return versionTag;
        },
        deleteCopy: async (fileId) => {
            for (const [id, { copy }] of copies) if (copy.fileId === fileId) copies.delete(id);
        },
        listRequests: async () => requests,
        saveRequest: async (request, fileId) => {
            requests = fileId ? requests.map((r) => (r.fileId === fileId ? { fileId, request } : r)) : [...requests, { fileId: `req-${++tag}`, request }];
        },
        deleteRequest: async (fileId) => void (requests = requests.filter((r) => r.fileId !== fileId)),
    };

    /** What an agent's write over the MCP leaves: a new copy version with `markdown` appended and `fields` set. */
    function agentWrite(id: string, markdown: string, fields: Partial<ConnectorCopy['metadata']> = {}) {
        const current = copies.get(id);
        const doc = new Y.Doc();
        if (current) Y.applyUpdate(doc, current.blob);
        appendMarkdown(doc, markdown);
        const base = current?.copy ?? { id, fileId: `copy-${id}`, versionTag: '', metadata: { title: '', tags: [], folderId: WORK, archivalStatus: 0 } };
        copies.set(id, {
            copy: { ...base, versionTag: `agent-${++tag}`, metadata: { ...base.metadata, ...fields, lastEditedBy: 'agent:claude-ai' } },
            blob: Y.encodeStateAsUpdate(doc),
        });
    }

    return {
        store,
        copies,
        images,
        written,
        agentWrite,
        index: () => index,
        requests: () => requests,
        addRequest: (request: AgentRequest) => void (requests = [...requests, { fileId: `req-${++tag}`, request }]),
    };
}

const fakeActions = (): ConnectorActions & { [K in keyof ConnectorActions]: ReturnType<typeof vi.fn> } => ({
    moveNote: vi.fn(async () => undefined),
    trashNote: vi.fn(async () => undefined),
    share: vi.fn(async () => undefined),
});

beforeAll(async () => setTestDb(await createTestDatabase()));
afterAll(async () => closeTestDatabase());
afterEach(() => vi.restoreAllMocks());
beforeEach(async () => {
    await resetTestDatabase();
    await upsertFolder(WORK, 'Work');
    await upsertFolder(VAULT, 'Vault', false, true);
    await upsertFolder(OTHER, 'Other');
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
        expect(drive.index().notes[NOTE]).toMatchObject({ access: 'write', fileId: `file-${NOTE}`, source: 'v1' });
        // The locked folder isn't listed either
        expect(drive.index().folders.map((f) => f.id)).toEqual([WORK]);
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
        expect(drive.index().notes[NOTE].source).toBe('v2');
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
        const copied = drive.index().notes[NOTE];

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
        expect(drive.index().notes[NOTE]).toEqual({ ...copied, mergeError: MERGE_ERROR });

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
        expect(drive.requests().map((r) => r.request)).toEqual([
            { kind: 'share', noteId: LOCKED, share, refused: 'Agents have no access to this note.' },
            { kind: 'share', noteId: NOTE, share, refused: 'Agents have no access to this note.' },
        ]);
    });

    it('refuses a share request without the opt-in or on a read-only copy', async () => {
        await addNote(NOTE, 'Plans', WORK);
        const drive = fakeDrive();
        const actions = fakeActions();
        await runConnectorPass(drive.store, actions, grants(), HOST);
        drive.addRequest({ kind: 'share', noteId: NOTE, share });

        await runConnectorPass(drive.store, actions, grants(), HOST);
        expect(drive.requests()[0].request).toMatchObject({ refused: expect.stringContaining('Let agents ask to share notes') });

        drive.addRequest({ kind: 'share', noteId: NOTE, share });
        await runConnectorPass(drive.store, actions, grants({ allowShareRequests: true, notes: { [NOTE]: 'read' } }), HOST);
        expect(drive.requests()[1].request).toMatchObject({ refused: 'The note is read-only for agents.' });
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

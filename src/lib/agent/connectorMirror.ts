/**
 * The app's side of the connector drive (#1543). One pass:
 * 1. takes in what agents wrote: a note an agent made becomes a real note on the note's home drive,
 *    and an agent's edit to a Read+write copy is merged into the original (Yjs merge; its title,
 *    tags, folder, trash and feed post as the app's own actions do them). Edits to a read-only
 *    copy are dropped: the copy is written again.
 * 2. carries out agents' share requests, or marks them refused, and drops stale and junk ones;
 * 3. makes the drive hold exactly the granted notes, each a current copy (none once read access
 *    has expired or been turned off), and writes the index.
 * Access requests wait for the owner (Settings → Agent access).
 * What the app knows of each copy (MirrorState) lives on the journal drive, never on the connector
 * drive, where an agent could forge it.
 */
import * as Y from 'yjs';
import { formatGuidId } from '@homebase-id/js-lib/helpers';
import type { DotYouClient } from '@homebase-id/js-lib/core';
import {
    getAllDocuments,
    getAllFolders,
    getDocumentUpdates,
    getSearchIndexEntry,
    getSyncRecord,
    replaceDocumentUpdates,
    savePendingImageUpload,
    saveDocumentUpdate,
    updateSyncStatus,
    upsertSearchIndex,
    upsertSyncRecord,
} from '@/lib/db';
import { getNewId } from '@/lib/utils';
import { extractPreviewTextFromYjs } from '@/lib/yjs-utils';
import { clearCover, clearDarkCover, getCover, setCover, setDarkCover } from '@/lib/editor/cover';
import { documentBroadcast } from '@/lib/broadcast';
import { JOURNAL_CONNECTOR_DRIVE, PAYLOAD_KEY_CONTENT } from '@/lib/homebase/config';
import { NotesDriveProvider } from '@/lib/homebase/NotesDriveProvider';
import { ConnectorDriveProvider, type StoredRequest } from '@/lib/homebase/ConnectorDriveProvider';
import { notesProviderFor } from '@/lib/homebase/noteDrive';
import { isZkEnabled } from '@/lib/homebase/zk';
import { hasChangesMissingFrom, mergeYjsDocuments } from '@/lib/homebase/sync/merge';
import { newNoteShareFields } from '@/lib/share/sharedFolder';
import { isAgentEditor } from './attribution';
import { readActive, type AgentGrants } from './grants';
import {
    agentChanges,
    agentFields,
    planMirror,
    publicIndex,
    shareRefusal,
    type AgentFields,
    type AgentRequest,
    type CopyAccess,
    type ConnectorIndex,
    type MirrorState,
    type Refusal,
} from './connector';
import type { DocumentMetadata, NoteFileContent, SearchIndexEntry, ShareRequest, SyncRecord } from '@/types';

/** A note's copy on the connector drive, as its file holds it. */
export interface ConnectorCopy {
    id: string;
    fileId: string;
    versionTag: string;
    /** Each payload's lastModified, by key: the cache-buster of its read (#451). */
    payloads: Record<string, number>;
    /** When the copy's file was last written (ms). */
    updated: number;
    metadata: AgentFields & Pick<DocumentMetadata, 'lastEditedBy'>;
}

/** The connector drive as a pass reads and writes it (createConnectorStore; a fake in tests). */
export interface ConnectorStore {
    /** The app's own record of the copies (on the journal drive, out of agents' reach). */
    loadState(): Promise<{ state: MirrorState; fileId?: string; versionTag?: string }>;
    saveState(state: MirrorState, fileId?: string, versionTag?: string): Promise<void>;
    /** The index the MCP reads. Agents can write it, so it is only ever written from the state. */
    loadIndex(): Promise<{ index: ConnectorIndex; fileId?: string; versionTag?: string }>;
    saveIndex(index: ConnectorIndex, fileId?: string, versionTag?: string): Promise<void>;
    listCopies(): Promise<ConnectorCopy[]>;
    /** The copy's Yjs content; null only when it has none, and throws when it couldn't be read. */
    readCopy(copy: ConnectorCopy): Promise<Uint8Array | null>;
    /** The copy's image `key`; null only when the copy has none, and throws when it couldn't be read. */
    readImage(copy: ConnectorCopy, key: string): Promise<Blob | null>;
    /** Writes note `id`'s copy from its original file (images by key) over the copy at `expected`; resolves to the copy's new versionTag. */
    writeCopy(id: string, record: SyncRecord, metadata: DocumentMetadata, yjsBlob: Uint8Array, expected: string | null): Promise<string>;
    deleteCopy(fileId: string): Promise<void>;
    /** The oldest requests of `kind` (at most MAX_REQUESTS_LISTED), and the files there that aren't requests of that kind. */
    listRequests<K extends AgentRequest['kind']>(kind: K): Promise<{ requests: StoredRequest<K>[]; invalid: string[] }>;
    deleteRequest(fileId: string): Promise<void>;
}

/** What a pass asks the app to do, as its own actions do it. */
export interface ConnectorActions {
    moveNote(id: string, folderId: string): Promise<unknown>;
    trashNote(id: string): Promise<void>;
    /** Carries out a share request on note `id`; resolves to why it couldn't, or undefined when done. */
    share(id: string, request: ShareRequest): Promise<string | undefined>;
    /** Whether note `id` is on the server (journal or private drive), though not on this device yet. */
    noteOnServer(id: string): Promise<boolean>;
    /** Whether feed post `postId` is the one note `id` published (its sourceNote marker). */
    isNotesFeedPost(id: string, postId: string): Promise<boolean>;
}

export function createConnectorStore(client: DotYouClient): ConnectorStore {
    const notes = new NotesDriveProvider(client, JOURNAL_CONNECTOR_DRIVE);
    const files = new ConnectorDriveProvider(client);
    return {
        loadState: () => files.loadState(),
        saveState: (state, fileId, versionTag) => files.saveState(state, fileId, versionTag),
        loadIndex: () => files.loadIndex(),
        saveIndex: (index, fileId, versionTag) => files.saveIndex(index, fileId, versionTag),
        listCopies: async () => {
            const copies: ConnectorCopy[] = [];
            let cursor: string | undefined;
            for (;;) {
                const page = await notes.queryNotes(cursor, 100);
                if (page.notes.length === 0) break;
                for (const file of page.notes) {
                    const { uniqueId, groupId, archivalStatus, content } = file.fileMetadata.appData;
                    if (!uniqueId || !content) continue;
                    const payloads = Object.fromEntries((file.fileMetadata.payloads ?? []).map((p) => [p.key, p.lastModified]));
                    copies.push({ id: uniqueId, fileId: file.fileId, versionTag: file.fileMetadata.versionTag, payloads, updated: file.fileMetadata.updated, metadata: copyMetadata(content, groupId, archivalStatus) });
                }
                if (!page.cursor || page.cursor === cursor) break;
                cursor = page.cursor;
            }
            return copies;
        },
        // Read at the payload's lastModified: without it the browser hands back the copy as first read,
        // and the agent's later edits are merged as nothing, then written over (#1580)
        // A payload the header doesn't list isn't there: that read is null, as a 404's would be. A listed
        // payload that won't read throws, so the copy stays for the next pass, never written over
        readCopy: async (copy) => {
            const lastModified = copy.payloads[PAYLOAD_KEY_CONTENT];
            if (lastModified === undefined) return null;
            const blob = await notes.getNotePayload(copy.fileId, undefined, lastModified);
            if (!blob) throw new Error(`Could not read the copy of ${copy.id}`);
            return blob;
        },
        readImage: async (copy, key) => {
            const lastModified = copy.payloads[key];
            if (lastModified === undefined) return null;
            const image = await notes.readPayloadBlob(copy.fileId, key, null, lastModified);
            if (!image) throw new Error(`Could not read image ${key} of the copy of ${copy.id}`);
            return image;
        },
        writeCopy: async (id, record, metadata, yjsBlob, expected) =>
            (await notesProviderFor(client, record).copyTo(notes, id, record.remoteFileId!, metadata, yjsBlob, false, expected, record.versionTag)).versionTag,
        deleteCopy: (fileId) => notes.deleteNote(fileId),
        listRequests: (kind) => files.listRequests(kind),
        deleteRequest: (fileId) => files.deleteRequest(fileId),
    };
}

const copyMetadata = (content: NoteFileContent, groupId: string | undefined, archivalStatus: number | undefined): ConnectorCopy['metadata'] => ({
    ...agentFields({ ...content, folderId: groupId ?? '', archivalStatus }),
    lastEditedBy: content.lastEditedBy,
});

/** The pending upload id of an image whose bytes are only on the copy, as a pasted image's is. */
async function queueCopyImage(store: ConnectorStore, copy: ConnectorCopy, docId: string, src: string): Promise<string | undefined> {
    const image = await store.readImage(copy, src.slice(`attachment://${copy.fileId}/`.length));
    if (!image) return undefined;
    const id = formatGuidId(getNewId());
    await savePendingImageUpload({
        id,
        noteDocId: docId,
        blobData: new Uint8Array(await image.arrayBuffer()),
        contentType: image.type,
        status: 'pending',
        retryCount: 0,
        createdAt: new Date().toISOString(),
    });
    return id;
}

/** Every image and cover src in `blob`. */
function imageSrcs(blob: Uint8Array): Set<string> {
    const doc = new Y.Doc();
    try {
        Y.applyUpdate(doc, blob);
        const srcs = new Set<string>();
        const walk = (node: Y.XmlElement | Y.XmlFragment) => {
            const src = node instanceof Y.XmlElement && node.nodeName === 'image' ? node.getAttribute('src') : undefined;
            if (typeof src === 'string') srcs.add(src);
            for (const child of node.toArray()) if (child instanceof Y.XmlElement || child instanceof Y.XmlFragment) walk(child);
        };
        walk(doc.getXmlFragment('prosemirror'));
        const cover = getCover(doc);
        for (const image of [cover, cover?.dark]) if (image) srcs.add(image.src);
        return srcs;
    } finally {
        doc.destroy();
    }
}

/**
 * `blob` with every image an agent added on the copy (`attachment://<copy>/<key>`, not yet
 * pending) queued as a pending upload of note `docId`, so sync uploads it to the original's file.
 * An image an agent pointed at any other file (`attachment://<other>/…`) that the note didn't
 * already have is removed: the app would read it with the owner's rights.
 */
async function takeCopyImages(store: ConnectorStore, copy: ConnectorCopy, docId: string, blob: Uint8Array, known: ReadonlySet<string>): Promise<Uint8Array> {
    const doc = new Y.Doc();
    try {
        Y.applyUpdate(doc, blob);
        const prefix = `attachment://${copy.fileId}/`;
        const onCopy = (src: unknown): src is string => typeof src === 'string' && src.startsWith(prefix);
        const foreign = (src: unknown) => typeof src === 'string' && src.startsWith('attachment://') && !src.startsWith(prefix) && !known.has(src);
        const nodes: Y.XmlElement[] = [];
        const strays: Y.XmlElement[] = [];
        const walk = (node: Y.XmlElement | Y.XmlFragment) => {
            if (node instanceof Y.XmlElement && node.nodeName === 'image') {
                const src = node.getAttribute('src');
                if (foreign(src)) strays.push(node);
                else if (onCopy(src) && !node.getAttribute('data-pending-id')) nodes.push(node);
            }
            for (const child of node.toArray()) if (child instanceof Y.XmlElement || child instanceof Y.XmlFragment) walk(child);
        };
        walk(doc.getXmlFragment('prosemirror'));
        for (const node of strays) {
            const parent = node.parent as Y.XmlElement | Y.XmlFragment;
            parent.delete(parent.toArray().indexOf(node), 1);
        }
        for (const node of nodes) {
            const pendingId = await queueCopyImage(store, copy, docId, node.getAttribute('src') as string);
            if (pendingId) node.setAttribute('data-pending-id', pendingId);
        }
        if (foreign(getCover(doc)?.src)) clearCover(doc);
        if (foreign(getCover(doc)?.dark?.src)) clearDarkCover(doc);
        const cover = getCover(doc);
        if (cover && onCopy(cover.src) && !cover.pendingId) {
            const pendingId = await queueCopyImage(store, copy, docId, cover.src);
            if (pendingId) setCover(doc, { ...cover, pendingId });
        }
        const dark = getCover(doc)?.dark;
        if (dark && onCopy(dark.src) && !dark.pendingId) {
            const pendingId = await queueCopyImage(store, copy, docId, dark.src);
            if (pendingId) setDarkCover(doc, { ...dark, pendingId });
        }
        return Y.encodeStateAsUpdate(doc);
    } finally {
        doc.destroy();
    }
}

/** A note an agent made on the connector drive, made a real note in its folder; pushed to its home drive by the next sync. */
async function takeInNewNote(store: ConnectorStore, copy: ConnectorCopy, folder: { isPublic?: boolean }, mayShare: boolean): Promise<void> {
    const blob = await store.readCopy(copy);
    const yjs = await takeCopyImages(store, copy, copy.id, blob ?? Y.encodeStateAsUpdate(new Y.Doc()), new Set());
    const now = new Date().toISOString();
    const metadata: DocumentMetadata = {
        title: copy.metadata.title || 'Untitled',
        folderId: copy.metadata.folderId,
        tags: copy.metadata.tags ?? [],
        timestamps: { created: now, modified: now },
        excludeFromAI: false,
        isPinned: false,
        ...(isAgentEditor(copy.metadata.lastEditedBy) && { lastEditedBy: copy.metadata.lastEditedBy }),
        // As a note made in the app: in a shared folder it starts public (#618), but only once the
        // owner let agents share notes; until then it is private there
        ...(mayShare && newNoteShareFields(folder)),
    };
    await saveDocumentUpdate(copy.id, yjs);
    await upsertSearchIndex({ docId: copy.id, title: metadata.title, plainTextContent: await extractPreviewTextFromYjs(copy.id, yjs), metadata });
    await upsertSyncRecord({ localId: copy.id, entityType: 'note', syncStatus: 'pending' });
}

/** An agent's write to a Read+write copy, merged into the original. Resolves true when the note changed. */
async function mergeAgentEdit(
    store: ConnectorStore,
    actions: ConnectorActions,
    copy: ConnectorCopy,
    base: AgentFields,
    folders: { agent: ReadonlySet<string>; isPublic: (folderId: string) => boolean; mayChangeVisibility: boolean }
): Promise<boolean> {
    const id = copy.id;
    let changed = false;
    const blob = await store.readCopy(copy);
    if (blob) {
        const updates = await getDocumentUpdates(id);
        const local = updates.length > 0 ? Y.mergeUpdates(updates) : null;
        const merged = await takeCopyImages(store, copy, id, await mergeYjsDocuments(id, blob), local ? imageSrcs(local) : new Set());
        if (!local || hasChangesMissingFrom(merged, local)) {
            await replaceDocumentUpdates(id, merged);
            documentBroadcast.notifyDocumentUpdated(id);
            changed = true;
        }
    }

    const { folderId, archivalStatus, ...fields } = agentChanges(base, copy.metadata);
    const entry = await getSearchIndexEntry(id);
    if (!entry) return changed;
    // Only a post this note published: "Update on feed" overwrites the post the note names
    if (fields.feedPostId && !(await actions.isNotesFeedPost(id, fields.feedPostId))) delete fields.feedPostId;
    const lastEditedBy = isAgentEditor(copy.metadata.lastEditedBy) ? copy.metadata.lastEditedBy : entry.metadata.lastEditedBy;
    if (changed || Object.keys(fields).length > 0) {
        // The note list shows the agent's edit at its time (#1599), unless the note changed here since
        const { timestamps } = entry.metadata;
        const edited = new Date(copy.updated).toISOString();
        const modified = edited > timestamps.modified ? edited : timestamps.modified;
        const metadata = { ...entry.metadata, ...fields, lastEditedBy, timestamps: { ...timestamps, modified } };
        const plainTextContent = changed ? await extractPreviewTextFromYjs(id, Y.mergeUpdates(await getDocumentUpdates(id))) : entry.plainTextContent;
        await upsertSearchIndex({ docId: id, title: metadata.title, plainTextContent, metadata });
        await updateSyncStatus(id, 'pending');
        changed = true;
    }
    // Only to a folder the agent can see, as update_note checks, and one that would make the note
    // public or private only once the owner let agents ask to share notes
    const visibilityKept = folders.isPublic(folderId ?? '') === folders.isPublic(entry.metadata.folderId);
    if (folderId && folderId !== entry.metadata.folderId && folders.agent.has(folderId) && (visibilityKept || folders.mayChangeVisibility)) {
        await actions.moveNote(id, folderId);
        changed = true;
    }
    if (archivalStatus === 2 && entry.metadata.archivalStatus !== 2) {
        await actions.trashNote(id);
        changed = true;
    }
    return changed;
}

const passListeners = new Set<() => void>();

/** An agent wrote on the connector drive (the app's socket saw it): run a pass now, not after the next sync. */
export const requestConnectorPass = () => passListeners.forEach((listener) => listener());

/** Calls `listener` on each requestConnectorPass; returns the unsubscribe. */
export function onConnectorPassRequest(listener: () => void): () => void {
    passListeners.add(listener);
    return () => void passListeners.delete(listener);
}

/** `run`, one at a time: a call while it runs queues exactly one more run after it, never drops it. */
export function coalesced(run: () => Promise<void>): () => Promise<void> {
    let running = false;
    let again = false;
    const call = async (): Promise<void> => {
        if (running) {
            again = true;
            return;
        }
        running = true;
        try {
            await run();
        } finally {
            running = false;
            if (again) {
                again = false;
                void call();
            }
        }
    };
    return call;
}

export const MERGE_ERROR = "Journal couldn't take in the last edit to this note yet. It retries on its next pass; don't redo the edit.";

const isOwnNote = (entry: SearchIndexEntry, host: string) => !entry.metadata.authorOdinId || entry.metadata.authorOdinId === host;

async function localState(grants: AgentGrants, host: string) {
    const [entries, folders] = await Promise.all([getAllDocuments(), getAllFolders()]);
    const own = entries.filter((e) => isOwnNote(e, host));
    const plan = planMirror(
        grants,
        folders,
        own.map((e) => ({ id: e.docId, folderId: e.metadata.folderId, excludeFromAI: e.metadata.excludeFromAI, locked: e.metadata.locked, archivalStatus: e.metadata.archivalStatus }))
    );
    return { notes: new Map(own.map((e) => [e.docId, e])), folders, plan, allNotes: new Set(entries.map((e) => e.docId)) };
}

/** A share request the app hasn't carried out (refused, or failing) is dropped after a week. */
export const REQUEST_TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Share requests carried out in one pass; the rest wait for the next. */
export const MAX_SHARES_PER_PASS = 20;
/** Access requests kept waiting for the owner; newer ones past this are deleted. */
export const MAX_ACCESS_REQUESTS = 20;
/** Refused share requests remembered for get_sharing. */
export const MAX_REFUSALS = 100;


const logError = (what: string) => (err: unknown) => console.error(`[connector] Could not ${what}:`, err);

/**
 * One pass over the connector drive (see the module doc). Resolves to the access requests waiting
 * for the owner, and whether a local note changed (so a sync should push it).
 */
export async function runConnectorPass(
    store: ConnectorStore,
    actions: ConnectorActions,
    grants: AgentGrants,
    host: string,
    now = Date.now()
): Promise<{ accessRequests: StoredRequest<'access'>[]; changed: boolean }> {
    const [{ state, fileId, versionTag }, published, copies, shareFiles, accessFiles] = await Promise.all([
        store.loadState(),
        store.loadIndex(),
        store.listCopies(),
        store.listRequests('share'),
        store.listRequests('access'),
    ]);
    let local = await localState(grants, host);
    let changed = false;
    // Copies whose agent write couldn't be taken in: left as they are, so the next pass retries
    const failed = new Set<string>();

    // 1. Agents' writes
    const folderById = new Map(local.folders.map((f) => [f.id, f]));
    const folders = {
        agent: new Set(local.plan.folders.map((f) => f.id)),
        isPublic: (folderId: string) => !!folderById.get(folderId)?.isPublic,
        mayChangeVisibility: !!grants.allowShareRequests,
    };
    for (const copy of copies) {
        const entry = state.notes[copy.id];
        try {
            if (!local.allNotes.has(copy.id)) {
                const folder = local.plan.folders.find((f) => f.id === copy.metadata.folderId);
                // Never under the id of a note this device hasn't pulled yet: that would merge into it
                if (!entry && folder?.access === 'write' && !(await actions.noteOnServer(copy.id))) {
                    await takeInNewNote(store, copy, folder, folders.mayChangeVisibility);
                    changed = true;
                }
            } else if (copy.versionTag !== entry?.copy && local.plan.notes.get(copy.id) === 'write') {
                // No entry: a note an agent made, taken in before; what differs from it now is the agent's
                const base = entry?.base ?? agentFields(local.notes.get(copy.id)!.metadata);
                if (await mergeAgentEdit(store, actions, copy, base, folders)) changed = true;
            }
        } catch (err) {
            failed.add(copy.id);
            console.error(`[connector] Could not take in the agent's write to ${copy.id}:`, err);
        }
    }
    if (changed) local = await localState(grants, host);

    // 2. Requests. Each share request is deleted once handled, its refusal kept in the state for
    // get_sharing; files that aren't requests, share requests failing for a week and access
    // requests past the cap are deleted too.
    const fresh = (r: { created: number }) => now - r.created <= REQUEST_TTL_MS;
    const accessRequests = accessFiles.requests;
    const refusals: Record<string, Refusal> = { ...state.refused };
    const refuse = ({ noteId, share }: StoredRequest<'share'>['request'], reason: string) => void (refusals[noteId] = { share, reason, at: now });
    const dropped = [...shareFiles.invalid, ...accessFiles.invalid, ...accessRequests.slice(MAX_ACCESS_REQUESTS).map((r) => r.fileId)];
    const waiting: StoredRequest<'share'>[] = [];
    for (const stored of shareFiles.requests) {
        // Refused as it was parsed (malformed)
        if (stored.request.refused) refuse(stored.request, stored.request.refused);
        if (stored.request.refused || !fresh(stored)) dropped.push(stored.fileId);
        else waiting.push(stored);
    }
    for (const { fileId: requestFileId, request } of waiting.slice(0, MAX_SHARES_PER_PASS)) {
        try {
            const note = local.notes.get(request.noteId);
            const reason =
                shareRefusal(grants, local.plan.notes.get(request.noteId), copies.some((c) => c.id === request.noteId), note?.metadata ?? {}, request.share) ??
                (await actions.share(request.noteId, request.share));
            if (reason) refuse(request, reason);
            else {
                delete refusals[request.noteId];
                changed = true;
            }
            dropped.push(requestFileId);
        } catch (err) {
            console.error(`[connector] Could not carry out the share request for ${request.noteId}:`, err);
        }
    }
    await Promise.all(dropped.map((id) => store.deleteRequest(id).catch(logError('delete a request'))));
    if (changed) local = await localState(grants, host);

    // 3. The drive holds exactly the granted notes, each a current copy
    // The newest refusals of the last week, so the state can't grow without end
    const refused = Object.fromEntries(
        Object.entries(refusals)
            .filter(([, refusal]) => now - refusal.at <= REQUEST_TTL_MS)
            .sort(([, a], [, b]) => b.at - a.at)
            .slice(0, MAX_REFUSALS)
    );
    const next: MirrorState = { version: 1, notes: {}, ...(Object.keys(refused).length > 0 && { refused }) };
    // Read access over (expired or turned off, #1559): no copy stays. What agents made was taken in above.
    const wanted = readActive(grants, now) ? local.plan.notes : new Map<string, CopyAccess>();
    const copyById = new Map(copies.map((c) => [c.id, c]));
    for (const copy of copies) {
        if (wanted.has(copy.id) || failed.has(copy.id)) continue;
        await store.deleteCopy(copy.fileId).catch(logError(`delete the copy of ${copy.id}`));
    }
    for (const [id, access] of wanted) {
        const entry = state.notes[id];
        const copy = copyById.get(id);
        if (failed.has(id)) {
            if (entry) next.notes[id] = { ...entry, mergeError: MERGE_ERROR };
            continue;
        }
        const record = await getSyncRecord(id);
        // Not on the server yet: copied once it is (its images are copied from its file)
        if (!record?.remoteFileId || !record.versionTag) continue;
        const current = entry && copy && entry.access === access && entry.fileId === record.remoteFileId && entry.source === record.versionTag && entry.copy === copy.versionTag;
        if (current) {
            next.notes[id] = entry;
            continue;
        }
        try {
            const metadata = local.notes.get(id)!.metadata;
            const updates = await getDocumentUpdates(id);
            const yjs = updates.length > 0 ? Y.mergeUpdates(updates) : Y.encodeStateAsUpdate(new Y.Doc());
            const written = await store.writeCopy(id, record, metadata, yjs, copy?.versionTag ?? null);
            next.notes[id] = { access, fileId: record.remoteFileId, ...(!record.zkDrive && { onJournalDrive: true as const }), source: record.versionTag, copy: written, base: agentFields(metadata) };
        } catch (err) {
            // Written again on the next pass (after a pull, if this device was behind); an agent's write that landed meanwhile is taken in first
            if (entry) next.notes[id] = entry;
            console.error(`[connector] Could not copy note ${id}:`, err);
        }
    }
    if (JSON.stringify(next) !== JSON.stringify(state)) await store.saveState(next, fileId, versionTag).catch(logError('save the mirror state'));
    // Written whenever it differs, so an index an agent forged is put right
    const index = publicIndex(local.plan.folders, next, grants.allowShareRequests, isZkEnabled());
    if (JSON.stringify(index) !== JSON.stringify(published.index)) {
        await store.saveIndex(index, published.fileId, published.versionTag).catch(logError('save the index'));
    }

    return { accessRequests: accessRequests.slice(0, MAX_ACCESS_REQUESTS), changed };
}

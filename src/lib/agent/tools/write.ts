/**
 * Pure write-tool handlers for the Journal MCP server (#169). Like mcp/tools/read.ts they
 * depend only on injected deps (mcp/drive.ts implements them against Homebase), so the
 * conflict/merge logic is unit-tested with fakes and real Yjs.
 *
 * Every edit is applied to the note's stored Yjs state (never a fresh doc), so the upload
 * is a causally-later update that the app CRDT-merges with anything typed meanwhile. The
 * upload carries the fetched versionTag; on a conflict the note is refetched and the same
 * operation re-applied to the fresh state.
 */
import * as Y from 'yjs';
import { formatGuidId } from '@homebase-id/js-lib/helpers';
import type { EncryptedKeyHeader } from '@homebase-id/js-lib/core';
import { getNewId } from '@/lib/utils';
import { getBlockStates } from '@/lib/liveBlockState';
import { folderAccess, type AgentGrants } from '@/lib/agent/grants';
import type { AgentRequest, CopyAccess } from '@/lib/agent/connector';
import { agentEditor } from '@/lib/agent/attribution';
import { newNoteShareFields, publicAfterMove } from '@/lib/share/sharedFolder';
import {
    appendMarkdown,
    replaceInNote as replaceInDoc,
    autoFetchedUrls,
    createDoc,
    editBlock as editBlockInDoc,
    localImageSources,
    noteBlocks,
    setMarkdown,
    toMarkdown,
    type BlockOp,
    type LinkTarget,
    type NoteBlock,
} from '@/lib/agent/editEngine';
import {
    advanceNextImageIndex,
    clearCover,
    clearDarkCover,
    getCover,
    isBelowMinCoverSize,
    readNextImageIndex,
    setCover,
    setDarkCover,
    type CoverImage,
    type CoverVariant,
} from '@/lib/editor/cover';
import { collectImageRefs } from '@/lib/yjs/imageRefs';
import { truncateAtWord } from '@/lib/share/publicCard';
import { parseAttachmentSrc } from '@/lib/utils/attachmentSrc';
import type { PreparedImage } from '@/lib/images/imageBytes';
import type { DocumentMetadata, ShareRequest } from '@/types';
import { linkTargets, noteAccess, parseBlockStates, toListResult, type ReadDeps, type NoteSummary, type NoteListResult } from './read';

/** Thrown by `uploadNoteEdit` when the note's versionTag is stale. */
export class VersionConflictError extends Error {
    constructor() {
        super('Version conflict');
        this.name = 'VersionConflictError';
    }
}

export interface NoteForEdit {
    summary: NoteSummary;
    doc: Y.Doc;
    versionTag: string;
    fileId: string;
    /** The fetched file's encrypted key header, handed back to `uploadNoteEdit`. */
    keyHeader?: EncryptedKeyHeader;
    metadata: DocumentMetadata;
}

export interface NoteEdit {
    fileId: string;
    versionTag: string;
    keyHeader?: EncryptedKeyHeader;
    metadata: DocumentMetadata;
    yjsBlob: Uint8Array;
    /** Image payload keys this edit stops using, deleted with the same upload. */
    toDeletePayloads?: string[];
}

export type WriteDeps = ReadDeps & {
    fetchNoteForEdit(id: string): Promise<NoteForEdit | null>;
    /** Resolves to the note's new `modified` (#1003). */
    uploadNoteEdit(id: string, edit: NoteEdit): Promise<string>;
    /** Resolves to the new note's `modified`. */
    createNote(uniqueId: string, metadata: DocumentMetadata, yjsBlob: Uint8Array): Promise<string>;
    /** Makes a note public or private as the app's Share dialog does (#1003); resolves to its new `modified`. */
    setNotePublic(id: string, fileId: string, isPublic: boolean): Promise<string>;
    /**
     * Adds `image` as a new jrnl_img payload on the note's file (as the app's image upload
     * does) and returns its payload key. `minIndex` is the note's own key counter.
     */
    uploadNoteImage(id: string, versionTag: string, image: PreparedImage, minIndex: number): Promise<string>;
    /** Moves the note to Trash (Homebase archivalStatus 2), like the app's trashNote. */
    trashNote(id: string, fileId: string): Promise<void>;
    /** Leaves an access request for the owner to approve or decline in Journal (#1543). */
    requestAccess(request: Extract<AgentRequest, { kind: 'access' }>): Promise<void>;
    /**
     * The MCP's (#1543): leaves a share request for the Journal app to carry out, replacing the
     * note's earlier one, or with null only drops that one. Takes the place of setNotePublic and
     * of the note's own shareRequest in share_note.
     */
    requestShare?(id: string, request: ShareRequest | null): Promise<void>;
    /** The MCP's (#1656): the note is known to be on the journal drive, where a person can't be an editor. */
    onJournalDrive?(id: string): Promise<boolean>;
    /** The MCP's (#1664): whether the app has private notes on; undefined when it hasn't said. */
    privateNotes?(): Promise<boolean | undefined>;
    /** The MCP's (#1543): the note's share request still waiting, and why the app refused it. */
    pendingShare?(id: string): Promise<(ShareRequest & { refused?: string }) | undefined>;
    /**
     * Reads and checks an image an agent hands a tool: a path to a file on this computer or a
     * base64 `data:` URI. The MCP server supplies it (mcp/imageSource.ts), so these handlers
     * stay free of Node APIs.
     */
    loadImage(image: string): Promise<PreparedImage>;
    /** The MCP client's `clientInfo.name` from the initialize handshake ('' if absent). */
    clientName(): string;
    /** The owner's identity, whose drive this is. */
    ownerIdentity(): string;
    /** A note's link in Journal (`noteShareUrl`), the one the Share dialog copies (#325). */
    shareLink(id: string): string;
};

const MAX_ATTEMPTS = 3;

/** Longest auto-fetched URL an agent may add (#948): a real image's or page's fits, a sentence doesn't. */
const MAX_FETCHED_URL_LENGTH = 100;

/** Most new auto-fetched URLs one write may add (#948), so short URLs can't add up to a note. */
const MAX_NEW_FETCHED_URLS_PER_WRITE = 5;

const PUBLIC_NOTICE = 'This note is public: anyone on the web can read this change on its share page.';

/** Widest fixed width that still fits a 390px phone frame. */
const PHONE_MAX_PX = 360;

const FIXED_WIDTH = [
    /(?<![\w-])(?:min-)?width\s*:\s*(\d+(?:\.\d+)?)px/gi,
    /(?<![\w-])min-w-\[(\d+(?:\.\d+)?)px\]/g,
    /(?<![\w-])w-\[(\d+(?:\.\d+)?)px\]/g,
    /<(?:svg|canvas)\b[^>]*?\swidth\s*=\s*["']?(\d+(?:\.\d+)?)(?:px)?["']?/gi,
];

/**
 * Obvious phone breakers in the html / react fences of `markdown` (#591): one line per
 * block, naming it by id. Advisory only; the write has already succeeded.
 */
export function liveBlockLayoutWarnings(markdown: string): string[] {
    const warnings: string[] = [];
    const fence = /^ {0,3}(`{3,}|~{3,})[ \t]*(html|react)\b([^\n]*)\n([\s\S]*?)^ {0,3}\1[`~]*[ \t]*$/gm;
    for (const [, , lang, info, code] of markdown.matchAll(fence)) {
        const id = /\bid=(\S+)/.exec(info)?.[1];
        const name = id ? `Block ${id}` : `An unnamed ${lang} block`;
        for (const pattern of FIXED_WIDTH) {
            const hit = [...code.matchAll(pattern)].find((m) => Number(m[1]) > PHONE_MAX_PX);
            if (hit) {
                warnings.push(`${name} sets ${hit[0].trim()}; it overflows a 390px phone. Use max-width or a fluid layout.`);
                break;
            }
        }
        const tall = /(?<![\w-])(?:min-h-screen|h-screen)(?![\w-])|(?<![\w.-])100vh\b/.exec(code);
        if (tall) warnings.push(`${name} uses ${tall[0]}, which is wrong in a note's frame. Size to the content height.`);
    }
    return warnings;
}

export function assertWritable(grants: AgentGrants, note: NoteForEdit | null, id: string): asserts note is NoteForEdit {
    const access = note ? noteAccess(grants, note.summary) : 'none';
    if (!note || access === 'none') throw new Error(`Note not found: ${id}`);
    if (access === 'read') throw new Error(`Note is read-only for agents: ${id}`);
}

function assertUnchangedSince(expectedModified: string | undefined, summary: NoteSummary, id: string): void {
    if (expectedModified !== undefined && Date.parse(expectedModified) !== Date.parse(summary.modified)) {
        throw new Error(`Note changed since ${expectedModified} (now ${summary.modified}); get_note it again: ${id}`);
    }
}

/** The note's metadata as the edit found it, and the note's `modified` after the edit. */
interface EditResult {
    metadata: DocumentMetadata;
    modified: string;
}

export async function editWithRetry(
    deps: WriteDeps,
    id: string,
    // May return image payload keys the edit stops using, to delete with the upload.
    apply: (doc: Y.Doc) => string[] | void,
    // `fetched`: grants and note the caller already holds, so the first attempt skips refetching them.
    opts: { metadata?: Partial<DocumentMetadata>; expectedModified?: string; fetched?: [AgentGrants, NoteForEdit] } = {}
): Promise<EditResult> {
    const lastEditedBy = agentEditor(deps.clientName());
    const [grants, firstNote] = opts.fetched ?? (await Promise.all([deps.loadGrants(), deps.fetchNoteForEdit(id)]));
    let sent: { client: number; clock: number } | undefined;

    for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
        // Access is re-checked on every fetch: a refetched note may have become excludeFromAI.
        const note = attempt === 0 ? firstNote : await deps.fetchNoteForEdit(id);
        assertWritable(grants, note, id);

        // A conflicting upload can still have been saved (#439). If the refetched doc already
        // holds its ops, the edit is in: re-applying it would duplicate it or fail on it.
        if (sent && Y.getState(note.doc.store, sent.client) >= sent.clock) return { metadata: note.metadata, modified: note.summary.modified };

        // Checked against the note as the agent's call found it; an edit landing while
        // uploading merges like any concurrent edit.
        if (attempt === 0) assertUnchangedSince(opts.expectedModified, note.summary, id);

        const toDeletePayloads = apply(note.doc) || undefined;
        const clock = Y.getState(note.doc.store, note.doc.clientID);
        // No ops of this doc's own (a title/tags-only edit, or ops merged in from an earlier
        // attempt) leaves the earlier record, if any, as what to detect.
        if (clock > 0) sent = { client: note.doc.clientID, clock };
        try {
            const modified = await deps.uploadNoteEdit(id, {
                fileId: note.fileId,
                versionTag: note.versionTag,
                keyHeader: note.keyHeader,
                metadata: { ...note.metadata, ...opts.metadata, lastEditedBy },
                yjsBlob: Y.encodeStateAsUpdate(note.doc),
                ...(toDeletePayloads?.length ? { toDeletePayloads } : {}),
            });
            return { metadata: note.metadata, modified };
        } catch (err) {
            if (!(err instanceof VersionConflictError)) throw err;
        }
    }
    throw new Error(`Note changed too often while editing; try again: ${id}`);
}

/**
 * Reads and checks every local image (file path or data: URI) in `markdown`, before
 * anything is written: one bad image rejects the whole call.
 */
async function loadBodyImages(deps: WriteDeps, markdown: string | undefined): Promise<Map<string, PreparedImage>> {
    const loaded = new Map<string, PreparedImage>();
    for (const src of markdown ? localImageSources(markdown) : []) {
        try {
            loaded.set(src, await deps.loadImage(src));
        } catch (err) {
            const label = src.startsWith('data:') ? 'data: URI' : src;
            throw new Error(`Image ${label}: ${err instanceof Error ? err.message : String(err)}`, { cause: err });
        }
    }
    return loaded;
}

/** The URLs opening a note with `markdown` fetches. One that doesn't parse is never fetched. */
function fetchedUrls(markdown: string): URL[] {
    // The base only completes a mermaid `//host/…`.
    return autoFetchedUrls(markdown).filter((src) => URL.canParse(src, 'https://x')).map((src) => new URL(src, 'https://x'));
}

/**
 * Opening a note fetches some URLs with no click, so a URL with room for note text would
 * hand that text to its host (#948). A short URL can still carry a little, and repeated
 * writes can add those up, which is why every write also names the hosts (`writeNotices`).
 */
function canCarryData(url: URL): boolean {
    return !!url.search || !!url.username || !!url.password || url.href.length > MAX_FETCHED_URL_LENGTH;
}

/**
 * Refuses auto-fetched URLs in `markdown` that could carry note text out, unless note `id`
 * already has them: update_note hands back what get_note returned. No flag lets a call
 * through, since text injected into a note could set it as well.
 */
async function assertNoDataInFetchedUrls(deps: WriteDeps, markdown: string | undefined, id?: string): Promise<void> {
    const urls = markdown ? fetchedUrls(markdown) : [];
    if (!urls.some(canCarryData) && urls.length <= MAX_NEW_FETCHED_URLS_PER_WRITE) return;
    const note = id ? await deps.fetchNoteForEdit(id) : null;
    const kept = new Set(note ? fetchedUrls(toMarkdown(note.doc)).map((url) => url.href) : []);
    const added = urls.filter((url) => !kept.has(url.href));
    const refused = added.find(canCarryData);
    if (refused) {
        throw new Error(
            `URL on ${refused.hostname} refused: it has a query string or is long enough to send note text to that host when the note opens. ` +
                'Save an image to a file and pass its path, and write a page as a plain link.'
        );
    }
    if (added.length > MAX_NEW_FETCHED_URLS_PER_WRITE) {
        throw new Error(
            `${added.length} new external URLs refused: one write may add ${MAX_NEW_FETCHED_URLS_PER_WRITE} images, link previews or diagram URLs, as together they could send note text out. ` +
                'Save images to files and pass their paths, and write pages as plain links.'
        );
    }
}

/**
 * The note's markdown once `edit` has run on a copy. An edit to part of a note can complete
 * or change a URL its own text doesn't hold, like `?d=secret` added to a card's link or
 * `mermaid` as a code block's language, so those writes are checked by what they leave.
 */
async function markdownAfter(deps: WriteDeps, id: string, edit: (copy: Y.Doc) => void): Promise<string> {
    const [grants, note] = await Promise.all([deps.loadGrants(), deps.fetchNoteForEdit(id)]);
    assertWritable(grants, note, id);
    const copy = new Y.Doc();
    Y.applyUpdate(copy, Y.encodeStateAsUpdate(note.doc));
    edit(copy);
    return toMarkdown(copy);
}

/** What a write's result tells the agent and the user (#948), as `note` like set_note_cover's. */
function writeNotices(isPublic: boolean | undefined, markdown: string | undefined): { note?: string } {
    const hosts = [...new Set(fetchedUrls(markdown ?? '').map((url) => url.hostname))];
    const hostNotice = `Opening this note fetches images, link previews or diagram content from ${hosts.join(', ')}, which can see when it is opened.`;
    const notices = [isPublic ? PUBLIC_NOTICE : undefined, hosts.length ? hostNotice : undefined].filter(Boolean);
    return notices.length ? { note: notices.join(' ') } : {};
}

/** The notes a note link in written markdown may point at (#561). */
async function loadLinkTargets(deps: ReadDeps): Promise<LinkTarget[]> {
    const [grants, notes] = await Promise.all([deps.loadGrants(), deps.listNotes()]);
    return linkTargets(grants, notes);
}

/**
 * `editWithRetry` for markdown that may hold local images (#415): each is uploaded as a
 * jrnl_img payload on the note's file, and `apply` gets the map from each image's local
 * source to its `attachment://` src, for the markdown converter to swap in.
 */
async function editWithBodyImages(
    deps: WriteDeps,
    id: string,
    loaded: Map<string, PreparedImage>,
    apply: (doc: Y.Doc, imageSrcs?: Map<string, string>) => string[] | void,
    opts: { metadata?: Partial<DocumentMetadata>; expectedModified?: string; dryRun?: boolean } = {}
): Promise<EditResult> {
    const { dryRun = true, ...editOpts } = opts;
    if (loaded.size === 0) return editWithRetry(deps, id, (doc) => apply(doc), editOpts);

    const [grants, note] = await Promise.all([deps.loadGrants(), deps.fetchNoteForEdit(id)]);
    assertWritable(grants, note, id);
    // The uploads below change the file's modified time, so the check has to come first.
    assertUnchangedSince(opts.expectedModified, note.summary, id);

    // An edit the engine rejects (old_text not found / ambiguous) must fail before anything
    // is uploaded, or the payloads stay orphaned on the note. `apply` can't be dry-run when
    // it keeps state between calls (update_note's cached rewrite), hence the opt-out.
    if (dryRun) {
        const copy = new Y.Doc();
        Y.applyUpdate(copy, Y.encodeStateAsUpdate(note.doc));
        apply(copy, new Map([...loaded.keys()].map((src, i) => [src, `attachment://${note.fileId}/dry-run-${i}`])));
    }

    const imageSrcs = new Map<string, string>();
    const payloadKeys: string[] = [];
    const minIndex = readNextImageIndex(note.doc);
    for (const [src, image] of loaded) {
        const payloadKey = await deps.uploadNoteImage(id, note.versionTag, image, minIndex);
        payloadKeys.push(payloadKey);
        imageSrcs.set(src, `attachment://${note.fileId}/${payloadKey}`);
    }
    return editWithRetry(
        deps,
        id,
        (doc) => {
            const toDelete = apply(doc, imageSrcs);
            payloadKeys.forEach((key) => advanceNextImageIndex(doc, key));
            return toDelete;
        },
        { ...editOpts, expectedModified: undefined }
    );
}

export async function createNote(
    deps: WriteDeps,
    params: { title: string; markdown: string; folderId: string; tags?: string[] }
): Promise<{ id: string; title: string; folderId: string; modified: string; note?: string }> {
    await assertNoDataInFetchedUrls(deps, params.markdown);
    const [grants, notes] = await Promise.all([deps.loadGrants(), deps.listNotes()]);
    const targets = linkTargets(grants, notes);
    const folder = (await deps.listFolders()).find((f) => f.id === params.folderId);
    const writable = folderAccess(grants, params.folderId) === 'write' && !!folder;
    if (!writable) throw new Error(`Folder not found: ${params.folderId}`);

    const id = formatGuidId(getNewId());
    const now = new Date().toISOString();
    // Same shape as persistNewNote (src/hooks/useNotes.ts), plus the agent attribution.
    const metadata: DocumentMetadata = {
        title: params.title || 'Untitled',
        folderId: params.folderId,
        tags: params.tags ?? [],
        timestamps: { created: now, modified: now },
        excludeFromAI: false,
        isPinned: false,
        lastEditedBy: agentEditor(deps.clientName()),
        // A note created in a shared folder starts public, as in the app (#618), once the owner let
        // agents share notes; until then the app takes it in private
        ...(grants.allowShareRequests && newNoteShareFields(folder)),
    };
    const images = await loadBodyImages(deps, params.markdown);
    // Built before anything is created, so a note link that can't be resolved fails the call first.
    const doc = createDoc(params.markdown, targets);
    const result = { id, title: metadata.title, folderId: metadata.folderId, ...writeNotices(metadata.isPublic, params.markdown) };
    if (images.size === 0) {
        const modified = await deps.createNote(id, metadata, Y.encodeStateAsUpdate(doc));
        return { ...result, modified };
    }

    // Images are payloads of the note's file, which only exists once created: create it
    // empty, then write the body like an append. A failed upload trashes the empty note.
    await deps.createNote(id, metadata, Y.encodeStateAsUpdate(createDoc('')));
    try {
        const { modified } = await editWithBodyImages(deps, id, images, (doc, imageSrcs) =>
            appendMarkdown(doc, params.markdown, imageSrcs, targets)
        );
        return { ...result, modified };
    } catch (err) {
        const created = await deps.fetchNoteForEdit(id).catch(() => null);
        if (created) await deps.trashNote(id, created.fileId).catch(() => undefined);
        throw err;
    }
}

/**
 * Asks the owner for access to a folder by name (#1543): one that exists, or a new one Journal
 * creates on approval. Nothing is granted until the owner approves it in Settings → Agent access.
 */
export async function requestAccess(
    deps: WriteDeps,
    params: { folder: string; access: CopyAccess; reason?: string }
): Promise<{ folder: string; access: CopyAccess; status: 'pending'; note: string }> {
    const folder = params.folder.trim();
    if (!folder) throw new Error('Folder name is required');
    const reason = params.reason?.trim();
    await deps.requestAccess({ kind: 'access', folder, access: params.access, ...(reason && { reason }), by: agentEditor(deps.clientName()), at: Date.now() });
    return {
        folder,
        access: params.access,
        status: 'pending',
        note: 'Nothing is granted until the owner approves it in Journal → Settings → Agent access. Check list_folders later.',
    };
}

/** A write's result: the note's id and new `modified` (#1003), and any notices. */
type WriteResult = { id: string; modified: string; note?: string };

export async function appendToNote(deps: WriteDeps, params: { id: string; markdown: string }): Promise<WriteResult> {
    await assertNoDataInFetchedUrls(deps, params.markdown, params.id);
    const [images, targets] = await Promise.all([loadBodyImages(deps, params.markdown), loadLinkTargets(deps)]);
    const { metadata, modified } = await editWithBodyImages(deps, params.id, images, (doc, imageSrcs) =>
        appendMarkdown(doc, params.markdown, imageSrcs, targets)
    );
    return { id: params.id, modified, ...writeNotices(metadata.isPublic, params.markdown) };
}

/** The engine's error (no match / several matches / lossy block) reaches the agent verbatim. */
export async function replaceInNote(
    deps: WriteDeps,
    params: { id: string; old_text: string; new_text: string }
): Promise<WriteResult> {
    const after = await markdownAfter(deps, params.id, (doc) => replaceInDoc(doc, params.old_text, params.new_text));
    await assertNoDataInFetchedUrls(deps, after, params.id);
    const [images, targets] = await Promise.all([loadBodyImages(deps, params.new_text), loadLinkTargets(deps)]);
    const { metadata, modified } = await editWithBodyImages(deps, params.id, images, (doc, imageSrcs) =>
        replaceInDoc(doc, params.old_text, params.new_text, imageSrcs, targets)
    );
    return { id: params.id, modified, ...writeNotices(metadata.isPublic, after) };
}

/**
 * Checks a move of note `id` to `folderId` (#1003) before anything is written. The target
 * folder only has to be visible to the agent: the owner allows moving into a read-only one.
 * The note must be writable, and one shared with people can't go into a shared folder,
 * whose notes are public (as in the app's useMoveNote). Returns the metadata the move sets:
 * a note going into a shared folder is published indexable unless the owner opted out.
 */
async function checkMove(deps: WriteDeps, id: string, folderId: string): Promise<Partial<DocumentMetadata>> {
    const [grants, folders, note] = await Promise.all([deps.loadGrants(), deps.listFolders(), deps.fetchNoteForEdit(id)]);
    assertWritable(grants, note, id);
    const to = folders.find((f) => f.id === folderId);
    if (!to || folderAccess(grants, folderId) === 'none') throw new Error(`Folder not found: ${folderId}`);
    if (to.isPublic && note.metadata.isCollaborative) {
        throw new Error(`Note is shared with people, so it can't move to the shared folder ${to.name}: ${id}`);
    }
    return { folderId, ...(to.isPublic && { shareIndexable: note.metadata.shareIndexable ?? true }) };
}

/**
 * Rewrites the body, title and/or tags as one edit on the stored Yjs state, so an open
 * editor merges it, and with `folderId` moves the note there, keeping its id. A move into or
 * out of a shared folder makes the note public or private, as in the app (#622).
 * With `expectedModified`, a note modified since is left unchanged.
 */
export async function updateNote(
    deps: WriteDeps,
    params: { id: string; markdown?: string; title?: string; tags?: string[]; folderId?: string; expectedModified?: string }
): Promise<WriteResult> {
    const { id, markdown, title, tags, folderId, expectedModified } = params;
    if (markdown === undefined && title === undefined && tags === undefined && folderId === undefined) {
        throw new Error('update_note: give markdown, title, tags or folderId');
    }
    await assertNoDataInFetchedUrls(deps, markdown, id);
    const metadata: Partial<DocumentMetadata> = {
        ...(title !== undefined && { title: title || 'Untitled' }),
        ...(tags !== undefined && { tags }),
        ...(folderId !== undefined && (await checkMove(deps, id, folderId))),
    };
    // The rewrite is diffed once, against the note as first fetched, and that update is merged
    // into any refetch: re-diffing against a refetched note would delete a concurrent edit.
    let rewrite: Uint8Array | undefined;
    const [images, targets] = await Promise.all([
        loadBodyImages(deps, markdown),
        markdown === undefined ? undefined : loadLinkTargets(deps),
    ]);
    const apply = (doc: Y.Doc, imageSrcs?: Map<string, string>) => {
        if (markdown === undefined) return;
        if (rewrite) return Y.applyUpdate(doc, rewrite);
        const before = Y.encodeStateVector(doc);
        setMarkdown(doc, markdown, imageSrcs, targets);
        rewrite = Y.encodeStateAsUpdate(doc, before);
    };
    const edited = await editWithBodyImages(deps, id, images, apply, { metadata, expectedModified, dryRun: false });
    let { modified } = edited;
    let isPublic = edited.metadata.isPublic;
    if (folderId !== undefined) {
        const folders = await deps.listFolders();
        const folderOf = (folder: string) => folders.find((f) => f.id === folder);
        const nextPublic = publicAfterMove(folderOf(edited.metadata.folderId), folderOf(folderId), isPublic);
        if (nextPublic !== !!isPublic) {
            const note = await deps.fetchNoteForEdit(id);
            if (!note) throw new Error(`Note not found: ${id}`);
            modified = await deps.setNotePublic(id, note.fileId, nextPublic);
        }
        isPublic = nextPublic;
    }
    return { id, modified, ...writeNotices(isPublic, markdown) };
}

/** A note's blocks with the ids `edit_block` takes. Here rather than in read.ts because it needs the note's Yjs doc. */
async function readNoteBlocks(deps: WriteDeps, id: string): Promise<{ note: NoteListResult; blocks: NoteBlock[]; doc: Y.Doc }> {
    const [grants, notes, note] = await Promise.all([deps.loadGrants(), deps.listNotes(), deps.fetchNoteForEdit(id)]);
    const access = note ? noteAccess(grants, note.summary) : 'none';
    if (!note || access === 'none') throw new Error(`Note not found: ${id}`);
    return { note: toListResult(note.summary, access), blocks: noteBlocks(note.doc, linkTargets(grants, notes)), doc: note.doc };
}

const headingLevel = (block: NoteBlock) => (block.type === 'heading' ? (block.attrs.level ?? 1) : 0);
const headingText = (block: NoteBlock) => block.markdown.replace(/^#+\s*/, '').trim().toLowerCase();

/** The heading named `section` and every block up to the next heading of its level or higher. */
function sectionBlocks(blocks: NoteBlock[], section: string): NoteBlock[] {
    const start = blocks.findIndex((block) => headingLevel(block) && headingText(block) === section.trim().toLowerCase());
    if (start < 0) throw new Error(`Section not found: ${section}`);
    const level = headingLevel(blocks[start]);
    const end = blocks.findIndex((block, i) => i > start && headingLevel(block) && headingLevel(block) <= level);
    return blocks.slice(start, end < 0 ? undefined : end);
}

/**
 * `get_note` with `format: "blocks"` (#560): the note's top-level blocks, or only `blockIds` or
 * one `section` (#1003). A table's `rows` only with `includeRows`, and no empty `attrs`.
 * `includeState`: the saved state of the returned live blocks (#1625).
 */
export async function getNoteBlocks(
    deps: WriteDeps,
    params: { id: string; blockIds?: string[]; section?: string; includeRows?: boolean; includeState?: boolean }
): Promise<
    NoteListResult & {
        blocks: (Omit<NoteBlock, 'attrs' | 'stateIds'> & { attrs?: NoteBlock['attrs'] })[];
        blockStates?: Record<string, unknown>;
    }
> {
    const { id, blockIds, section, includeRows, includeState } = params;
    if (blockIds && section !== undefined) throw new Error('get_note: give blockIds or section, not both');
    const { note, blocks, doc } = await readNoteBlocks(deps, id);
    let picked = blocks;
    if (blockIds) {
        const missing = blockIds.filter((blockId) => !blocks.some((block) => block.id === blockId));
        if (missing.length) throw new Error(`Block not found: ${missing.join(', ')}`);
        picked = blocks.filter((block) => blockIds.includes(block.id));
    } else if (section !== undefined) {
        picked = sectionBlocks(blocks, section);
    }
    return {
        ...note,
        blocks: picked.map(({ id, type, markdown, rows, attrs }) => ({
            id,
            type,
            markdown,
            ...(Object.keys(attrs).length && { attrs }),
            ...(includeRows && rows && { rows }),
        })),
        ...(includeState && {
            blockStates: parseBlockStates(getBlockStates(doc), new Set(picked.flatMap((block) => block.stateIds))),
        }),
    };
}

/** Longest preview of a non-heading block in an outline. */
const OUTLINE_PREVIEW_LENGTH = 80;

/** `get_note` with `format: "outline"` (#1003): each block's id, type and a short preview; headings in full. */
export async function getNoteOutline(
    deps: WriteDeps,
    params: { id: string }
): Promise<NoteListResult & { blocks: { id: string; type: string; preview: string }[] }> {
    const { note, blocks } = await readNoteBlocks(deps, params.id);
    return {
        ...note,
        blocks: blocks.map((block) => {
            const text = block.markdown.replace(/\s+/g, ' ').trim();
            return { id: block.id, type: block.type, preview: headingLevel(block) ? text : truncateAtWord(text, OUTLINE_PREVIEW_LENGTH) };
        }),
    };
}

/** One block op (#560), by the block's id from `getNoteBlocks`. Returns the ids the op leaves. */
export async function editBlock(
    deps: WriteDeps,
    params: { note_id: string; block_id: string; op: BlockOp; expectedModified?: string }
): Promise<{ id: string; block_ids: string[]; modified: string; note?: string }> {
    const { note_id, block_id, op, expectedModified } = params;
    const markdown = 'markdown' in op ? op.markdown : op.type === 'insert_row' ? op.cells?.join('\n\n') : undefined;
    const after = await markdownAfter(deps, note_id, (doc) => editBlockInDoc(doc, block_id, op));
    await assertNoDataInFetchedUrls(deps, after, note_id);
    let blockIds: string[] = [];
    const [images, targets] = await Promise.all([loadBodyImages(deps, markdown), loadLinkTargets(deps)]);
    const { metadata, modified } = await editWithBodyImages(
        deps,
        note_id,
        images,
        (doc, imageSrcs) => {
            blockIds = editBlockInDoc(doc, block_id, op, imageSrcs, targets);
        },
        { expectedModified }
    );
    return { id: note_id, block_ids: blockIds, modified, ...writeNotices(metadata.isPublic, after) };
}

/** Moves a note to Trash, where the owner can restore it. Never deletes permanently. */
export async function deleteNote(deps: WriteDeps, params: { id: string }): Promise<{ id: string; state: 'trashed' }> {
    const [grants, note] = await Promise.all([deps.loadGrants(), deps.fetchNoteForEdit(params.id)]);
    assertWritable(grants, note, params.id);
    await deps.trashNote(params.id, note.fileId);
    return { id: params.id, state: 'trashed' };
}

/**
 * The payload keys of `removed` images (on this note's file) that `doc` no longer uses as
 * a cover or in its body, so they are deleted as the app deletes a replaced cover.
 */
function unusedImageKeys(doc: Y.Doc, fileId: string, removed: (CoverImage | null | undefined)[]): string[] {
    const keyOf = (src: string) => parseAttachmentSrc(src, fileId)?.payloadKey;
    const cover = getCover(doc);
    const inUse = new Set([
        ...[cover, cover?.dark].map((image) => image && keyOf(image.src)),
        ...collectImageRefs(doc.getXmlFragment('prosemirror')).filter((ref) => ref.fileId === fileId).map((ref) => ref.payloadKey),
    ]);
    const keys = removed.map((image) => image && keyOf(image.src));
    return [...new Set(keys)].filter((key): key is string => !!key && !inUse.has(key));
}

/** Advice for a cover image the server can't resize itself: too small, or far from the ~1.9:1 frame. */
function coverSizeAdvice(width: number, height: number): string | undefined {
    const fix = 'Crop it to about 1.9:1 and resize it to 2400×1260 before setting it, e.g. on macOS ' +
        '`sips -c <h> <w> in.jpg --out crop.jpg && sips -z 1260 2400 crop.jpg`, or ImageMagick ' +
        '`magick in.jpg -resize 2400x1260^ -gravity center -extent 2400x1260 out.jpg`.';
    if (isBelowMinCoverSize(width, height)) {
        return `This image is ${width}×${height}, below the 1200×630 minimum, so the cover looks soft. Use a larger image. ${fix}`;
    }
    const ratio = width / height;
    // ponytail: fixed band around the 1.9:1 card shape; the editor's cover strip is wider still on desktop.
    if (ratio < 1.5 || ratio > 2.5) {
        return `This image is ${width}×${height}; the cover shows a strip of about 1.9:1, so most of it is cut off around positionY. ${fix}`;
    }
    return undefined;
}

const noCover = (id: string) => new Error(`Note has no cover; set the light cover before the dark one: ${id}`);

/**
 * Sets a note's cover (with `dark`, its dark-mode cover) from a local file path or a
 * data: URI (#516). The image is checked and stripped of metadata, uploaded as a jrnl_img
 * payload on the note's file, then set as the cover; a replaced cover's payload is deleted.
 */
export async function setNoteCover(
    deps: WriteDeps,
    params: { id: string; image: string; positionY?: number; dark?: boolean }
): Promise<{ id: string; variant: CoverVariant; src: string; positionY: number; modified: string; note?: string }> {
    const { id, dark = false } = params;
    const positionY = Math.round(params.positionY ?? 50);
    if (!(positionY >= 0 && positionY <= 100)) throw new Error('positionY must be between 0 and 100');

    const [grants, note] = await Promise.all([deps.loadGrants(), deps.fetchNoteForEdit(id)]);
    assertWritable(grants, note, id);
    if (dark && !getCover(note.doc)) throw noCover(id);
    const image = await deps.loadImage(params.image);

    const payloadKey = await deps.uploadNoteImage(id, note.versionTag, image, readNextImageIndex(note.doc));
    const next: CoverImage = { src: `attachment://${note.fileId}/${payloadKey}`, positionY };
    const { modified } = await editWithRetry(deps, id, (doc) => {
        const old = getCover(doc);
        if (dark) {
            if (!old) throw noCover(id);
            setDarkCover(doc, next);
        } else {
            setCover(doc, next);
        }
        advanceNextImageIndex(doc, payloadKey);
        return unusedImageKeys(doc, note.fileId, [dark ? old?.dark : old]);
    });

    // The link card is drawn from the light cover, with a canvas this server doesn't have.
    const publicNote =
        "This note is public. Its link-preview card image can't be drawn here, so link previews show " +
        'the plain cover until the note is next saved in the Journal app, which redraws the card.';
    const notes = [coverSizeAdvice(image.width, image.height), note.metadata.isPublic && !dark ? publicNote : undefined].filter(Boolean);
    return { id, variant: dark ? 'dark' : 'light', ...next, modified, ...(notes.length ? { note: notes.join(' ') } : {}) };
}

/** Removes a note's cover (and its dark cover with it), or with `dark` only the dark cover. */
export async function clearNoteCover(
    deps: WriteDeps,
    params: { id: string; dark?: boolean }
): Promise<{ id: string; variant: CoverVariant; cleared: boolean; modified: string }> {
    const { id, dark = false } = params;
    const variant = dark ? 'dark' : 'light';
    const [grants, note] = await Promise.all([deps.loadGrants(), deps.fetchNoteForEdit(id)]);
    assertWritable(grants, note, id);
    const cover = getCover(note.doc);
    // Nothing to clear: no upload, so the note isn't marked as edited by the agent.
    if (!(dark ? cover?.dark : cover)) return { id, variant, cleared: false, modified: note.summary.modified };

    const { modified } = await editWithRetry(deps, id, (doc) => {
        const old = getCover(doc);
        if (dark) clearDarkCover(doc);
        else clearCover(doc);
        return unusedImageKeys(doc, note.fileId, dark ? [old?.dark] : [old, old?.dark]);
    });
    return { id, variant, cleared: true, modified };
}

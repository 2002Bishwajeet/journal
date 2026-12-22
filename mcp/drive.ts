import * as Y from 'yjs';
import { NotesDriveProvider } from '@/lib/homebase/NotesDriveProvider';
import { ConnectorDriveProvider } from '@/lib/homebase/ConnectorDriveProvider';
import { JOURNAL_CONNECTOR_DRIVE } from '@/lib/homebase/config';
import { fenceBlockStates, toMarkdown, type LinkTarget } from '@/lib/agent/editEngine';
import { indexGrants } from '@/lib/agent/connector';
import { previewTextFromFragment } from '@/lib/yjs/previewText';
import { retargetAttachments } from '@/lib/yjs/imageRefs';
import { CODE_SEPARATOR } from '@/lib/previewText';
import { noteShareUrl } from '@/lib/share/sharedFolder';
import { getExtendAppRegistrationParams, type TargetDriveAccessRequest } from '@homebase-id/js-lib/auth';
import { getSecurityContext, type DotYouClient, type HomebaseFile } from '@homebase-id/js-lib/core';
import { drivesEqual, getUniqueDrivesWithHighestPermission, stringifyToQueryParams } from '@homebase-id/js-lib/helpers';
import { BlogConfig, getPostByGlobalTransitId } from '@homebase-id/js-lib/public';
import { hasEdits, type ImageEdits } from '@/lib/images/imageEdits';
import { sniffImageType, stripImageMetadata } from '@/lib/images/imageBytes';
import { publishNoteToFeed } from '@/lib/share/publishNoteToFeed';
import type { PreparedImage } from '@/lib/images/imageBytes';
import type { DocumentMetadata, NoteFileContent } from '@/types';
import type { NoteSummary } from '@/lib/agent/tools/read';
import { VersionConflictError, type NoteEdit, type NoteForEdit } from '@/lib/agent/tools/write';
import type { McpCredentials } from './credentials';
import { holdsJournalDriveGrant, oldGrantMessage, ownerConsoleAppUrl } from '@/lib/agent/oldGrant';
import { createClient } from './client';
import { JOURNAL_MCP_APP_ID, MCP_FEED_DRIVE_REQUEST, appOrigin, mcpDriveRequests } from './config';
import type { FeedDeps } from './feed';
import { createNoteTextCache } from './noteTextCache';
import type { McpDriveDeps } from './createServer';

export function toNoteSummary(file: HomebaseFile<NoteFileContent>): NoteSummary | null {
    const uniqueId = file.fileMetadata.appData.uniqueId;
    const content = file.fileMetadata.appData.content;
    // A note in Trash (archivalStatus 2) is gone for agents, as for the app's lists.
    if (!uniqueId || !content || file.fileMetadata.appData.archivalStatus === 2) return null;

    return {
        id: uniqueId,
        title: content.title,
        folderId: file.fileMetadata.appData.groupId ?? '',
        tags: content.tags ?? [],
        modified: new Date(file.fileMetadata.updated).toISOString(),
        excludeFromAI: content.excludeFromAI,
        locked: content.locked === true,
    };
}

/**
 * Follows `cursor` until the drive returns an empty page, dropping null items. Homebase
 * never returns an empty cursor: past the last result it keeps returning an empty page
 * with the same cursor, so the empty page is the only end signal.
 */
export async function collectPages<T>(
    fetchPage: (cursor: string | undefined) => Promise<{ items: (T | null)[]; cursor: string }>
): Promise<T[]> {
    const all: T[] = [];
    let cursor: string | undefined;
    do {
        const page = await fetchPage(cursor);
        if (page.items.length === 0) break;
        for (const item of page.items) if (item) all.push(item);
        cursor = page.cursor || undefined;
    } while (cursor);
    return all;
}

// As bakeImageEdits: kept as they are when unedited (animation, vectors).
const KEEP_TYPES = ['image/gif', 'image/svg+xml'];

/**
 * In place of the app's canvas redraw (bakeImageEdits): an unedited GIF or SVG as it is, a
 * PNG, JPEG or WebP without its metadata. Anything else, or an edited image, needs the app.
 */
export async function stripForFeed(image: Blob, edits: ImageEdits): Promise<Blob> {
    const appOnly = (what: string) => new Error(`publish_to_feed: the note has ${what}, which only the Journal app can publish. Nothing was published.`);
    if (hasEdits(edits)) throw appOnly('a cropped, rotated or flipped image');
    if (KEEP_TYPES.includes(image.type)) return image;
    const bytes = new Uint8Array(await image.arrayBuffer());
    const type = sniffImageType(bytes);
    if (!type) throw appOnly(`an image of type ${image.type || 'unknown'}`);
    return new Blob([new Uint8Array(stripImageMetadata(bytes, type))], { type });
}

/**
 * The extend-registration page that gives this app the drives in `requests` it doesn't have yet
 * (as useMissingPermissions: the highest grant on a drive covers what is asked for), or null.
 */
async function missingGrantUrl(client: DotYouClient, identity: string, requests: TargetDriveAccessRequest[]): Promise<string | null> {
    const context = await getSecurityContext(client);
    const grants = getUniqueDrivesWithHighestPermission(context.permissionContext.permissionGroups.flatMap((g) => g.driveGrants));
    const missing = requests.filter((request) => {
        const asked = request.permissions.reduce((a, b) => a + b, 0);
        return !grants.some((g) => drivesEqual(g.permissionedDrive.drive, request) && g.permissionedDrive.permission.reduce((a, b) => a + b, 0) >= asked);
    });
    if (missing.length === 0) return null;
    const params = getExtendAppRegistrationParams(JOURNAL_MCP_APP_ID, missing, undefined, undefined, undefined, appOrigin());
    return `https://${identity}/owner/appupdate?${stringifyToQueryParams(params)}`;
}

/**
 * FeedDeps (mcp/feed.ts) on the app's publish code, from the note's copy on the connector drive.
 * Images are not redrawn (no canvas in Node): their metadata is stripped, and a note with a
 * cropped, rotated or flipped image is left for the app to publish. `sourceFileId`: the original's
 * file, whose attachment srcs the copy keeps (its images are on the copy under the same keys).
 */
export function createFeedDeps(
    client: DotYouClient,
    notesProvider: NotesDriveProvider,
    identity: string,
    sourceFileId: (id: string) => Promise<string | undefined>
): FeedDeps {
    // As the app: a link to a public note goes to its share page, any other is its label.
    async function publicNoteUrl(id: string): Promise<string | null> {
        const file = await notesProvider.getNote(id).catch(() => null);
        const live = file && file.fileMetadata.appData.archivalStatus !== 2;
        return live && file.fileMetadata.appData.content?.isPublic ? noteShareUrl(appOrigin(), identity, id) : null;
    }

    return {
        missingGrantUrl: () => missingGrantUrl(client, identity, [MCP_FEED_DRIVE_REQUEST]),
        publish: async (note, summary) => {
            const from = await sourceFileId(note.summary.id);
            const ydoc = new Y.Doc();
            const state = Y.encodeStateAsUpdate(note.doc);
            Y.applyUpdate(ydoc, from ? retargetAttachments(state, from, note.fileId) : state);
            return publishNoteToFeed(client, {
                noteId: note.summary.id,
                ydoc,
                title: note.metadata.title,
                summary,
                noteFileId: note.fileId,
                noteDrive: JOURNAL_CONNECTOR_DRIVE,
                feedPostId: note.metadata.feedPostId,
                publicNoteUrl,
                bakeImage: stripForFeed,
            });
        },
        postUrl: async (postId) => {
            const post = await getPostByGlobalTransitId(client, BlogConfig.PublicChannelId, postId);
            const key = post?.fileMetadata.appData.content.slug || postId;
            return `https://${identity}/posts/${BlogConfig.PublicChannelSlug}/${key}`;
        },
    };
}

/**
 * Implements ReadDeps (src/lib/agent/tools/read.ts) and the drive half of WriteDeps
 * (src/lib/agent/tools/write.ts; `clientName` comes from the MCP server) against the connector
 * drive (#1543), the only notes drive this app's grant names: the copies the Journal app keeps
 * there of the notes the owner grants, with the NotesDriveProvider the app uses (imported
 * directly, not through the @/lib/homebase barrel, which also re-exports SyncService and pulls in
 * PGlite). Each copy's access comes from the app's index. The app takes in what is written here:
 * edits, new notes, trash, moves, and requests to share or for access.
 */
export function createDriveDeps(creds: McpCredentials): McpDriveDeps {
    const client = createClient(creds);
    const notesProvider = new NotesDriveProvider(client, JOURNAL_CONNECTOR_DRIVE);
    const connector = new ConnectorDriveProvider(client);

    // Re-read on every call, so an ungrant applies on the very next call. A login from before
    // #1543 has no grant on the connector drive: say how to give it.
    async function loadIndex() {
        try {
            return (await connector.loadIndex()).index;
        } catch (err) {
            const url = await missingGrantUrl(client, creds.identity, mcpDriveRequests).catch(() => null);
            if (!url) throw err;
            throw new Error(
                "Journal MCP can't reach the notes you share with agents yet. " +
                    `Open this link in a browser signed in to your Homebase to allow it, then retry: ${url}`,
                { cause: err }
            );
        }
    }

    const loadGrants = async () => indexGrants(await loadIndex());

    const listFolders = async () => (await loadIndex()).folders.map(({ id, name, isPublic }) => ({ id, name, isPublic }));

    const listNotes = () =>
        collectPages(async (cursor) => {
            const page = await notesProvider.queryNotes(cursor, 100);
            return { items: page.notes.map(toNoteSummary), cursor: page.cursor };
        });

    async function fetchNoteForEdit(id: string): Promise<NoteForEdit | null> {
        const file = await notesProvider.getNote(id, undefined, { decrypt: false });
        if (!file) return null;

        // Fetched with decrypt:false so the header keeps its encrypted key header for the
        // upload; the content is still the encrypted string (getNote's type says otherwise)
        // and is decrypted separately.
        // Load the stored state, never a fresh doc, so the edit is causally after it.
        const [content, payload] = await Promise.all([
            notesProvider.dsrToContent(file, true),
            notesProvider.getNotePayload(file.fileId, undefined, file.fileMetadata.updated),
        ]);
        if (!content) return null;
        const appData = { ...file.fileMetadata.appData, content };
        const summary = toNoteSummary({ ...file, fileMetadata: { ...file.fileMetadata, appData } });
        if (!summary) return null;

        const doc = new Y.Doc();
        if (payload && payload.length > 0) Y.applyUpdate(doc, payload);

        const metadata: DocumentMetadata = {
            title: content.title,
            folderId: summary.folderId,
            tags: content.tags,
            timestamps: {
                created: new Date(file.fileMetadata.appData.userDate || file.fileMetadata.created).toISOString(),
                modified: summary.modified,
            },
            excludeFromAI: content.excludeFromAI ?? false,
            isPinned: content.isPinned,
            isPublic: content.isPublic,
            // Kept so an agent edit of a public note keeps its link-card text and indexing.
            shareDescription: content.shareDescription,
            shareIndexable: content.shareIndexable,
            shareUnlisted: content.shareUnlisted,
            // Kept so a publish to the feed after an agent edit updates the same post (#1074),
            // with the summary the author wrote (#1360).
            feedPostId: content.feedPostId,
            feedSummary: content.feedSummary,
            archivalStatus: file.fileMetadata.appData.archivalStatus,
            isCollaborative: content.isCollaborative,
            circleIds: content.circleIds,
            odinIds: content.odinIds,
            editorOdinIds: content.editorOdinIds,
            recipients: content.recipients,
            viewerCircleIds: content.viewerCircleIds,
            viewerRecipients: content.viewerRecipients,
            lastEditedBy: content.lastEditedBy,
            locked: content.locked,
        };

        return {
            summary,
            doc,
            versionTag: file.fileMetadata.versionTag,
            fileId: file.fileId,
            // Reused by the upload that follows (as SyncService caches it) so the payload is
            // encrypted with the file's own key.
            keyHeader: file.sharedSecretEncryptedKeyHeader,
            metadata,
        };
    }

    async function getNote(id: string, targets?: readonly LinkTarget[]) {
        const [note, index] = await Promise.all([fetchNoteForEdit(id), loadIndex()]);
        // The id and time only, for Settings → Agent access; a log that can't be written never stops a read
        if (note) void connector.recordReads([id]).catch(() => {});
        return (
            note && {
                summary: note.summary,
                markdown: toMarkdown(note.doc, targets),
                mergeError: index.notes[id]?.mergeError,
                blockStates: fenceBlockStates(note.doc),
            }
        );
    }

    /** A note's plain text for search, kept until the note changes. */
    const getNoteText = createNoteTextCache(async (id) => {
        const note = await fetchNoteForEdit(id);
        if (!note) return null;
        const text = previewTextFromFragment(note.doc.getXmlFragment('prosemirror')).replace(CODE_SEPARATOR, ' ');
        return { modified: note.summary.modified, text };
    });

    /** The note's `modified` as the drive has it now: an upload's result doesn't carry it. */
    async function modifiedOf(id: string): Promise<string> {
        const file = await notesProvider.getNote(id, undefined, { decrypt: false });
        if (!file) throw new Error(`Note not found: ${id}`);
        return new Date(file.fileMetadata.updated).toISOString();
    }

    async function uploadNoteEdit(id: string, edit: NoteEdit): Promise<string> {
        await notesProvider.updateNote(
            id,
            edit.fileId,
            edit.versionTag,
            edit.metadata,
            undefined,
            undefined,
            edit.yjsBlob,
            edit.keyHeader,
            {
                onVersionConflict: () => {
                    throw new VersionConflictError();
                },
                toDeletePayloads: edit.toDeletePayloads?.map((key) => ({ key })),
            }
        );
        return modifiedOf(id);
    }

    async function uploadNoteImage(id: string, versionTag: string, image: PreparedImage, minIndex: number): Promise<string> {
        const file = new Blob([new Uint8Array(image.bytes)], { type: image.contentType });
        // No canvas in Node for thumbnails: the natural size makes the image its own thumbnail.
        const naturalSize = { pixelWidth: image.width, pixelHeight: image.height };
        const { payloadKey } = await notesProvider.addImageToNote(id, versionTag, { file, naturalSize }, minIndex);
        return payloadKey;
    }

    async function createNote(uniqueId: string, metadata: DocumentMetadata, yjsBlob: Uint8Array): Promise<string> {
        await notesProvider.createNote(uniqueId, metadata, yjsBlob);
        return modifiedOf(uniqueId);
    }

    async function trashNote(id: string, fileId: string): Promise<void> {
        // The same header-only patch as the app's trashNote; the app trashes the original.
        await notesProvider.setNoteArchivalStatus(id, 2, fileId);
    }

    const shareRequestsOf = async (id: string) =>
        (await connector.listRequests('share')).requests.filter((stored) => stored.request.noteId === id);

    // #1558: a login from before #1543 can still read the whole journal drive, and only the owner can
    // remove that. Refuse every call until it is gone; a pass is remembered, a refusal re-checked.
    let grantChecked = false;
    async function refuseOldGrant() {
        if (grantChecked) return;
        if (holdsJournalDriveGrant(await getSecurityContext(client))) {
            throw new Error(oldGrantMessage(ownerConsoleAppUrl(client.getRoot(), JOURNAL_MCP_APP_ID)));
        }
        grantChecked = true;
    }
    const guard = <A extends unknown[], R>(fn: (...args: A) => R) => async (...args: A): Promise<Awaited<R>> => {
        await refuseOldGrant();
        return await fn(...args);
    };

    const deps: McpDriveDeps = {
        loadGrants,
        listFolders,
        listNotes,
        getNote,
        getNoteText,
        fetchNoteForEdit,
        uploadNoteEdit,
        uploadNoteImage,
        createNote,
        // A move into or out of a shared folder: the app makes the note public or private as it takes the move in.
        setNotePublic: (id) => modifiedOf(id),
        trashNote,
        requestShare: async (id, request) => {
            await Promise.all((await shareRequestsOf(id)).map((stored) => connector.deleteRequest(stored.fileId)));
            if (request) await connector.saveRequest({ kind: 'share', noteId: id, share: request });
        },
        onJournalDrive: async (id) => !!(await loadIndex()).notes[id]?.onJournalDrive,
        privateNotes: async () => (await loadIndex()).privateNotes,
        pendingShare: async (id) => {
            const [[stored], index] = await Promise.all([shareRequestsOf(id), loadIndex()]);
            if (stored) return { ...stored.request.share, ...(stored.request.refused && { refused: stored.request.refused }) };
            // Refused requests are deleted once the app records why in the index
            const refusal = index.refused?.[id];
            return refusal && { ...refusal.share, refused: refusal.reason };
        },
        requestAccess: (request) => connector.saveRequest(request),
        ownerIdentity: () => creds.identity,
        shareLink: (id) => noteShareUrl(appOrigin(), creds.identity, id),
        feed: createFeedDeps(client, notesProvider, creds.identity, async (id) => (await loadIndex()).notes[id]?.fileId),
    };
    // ownerIdentity and shareLink are synchronous and read nothing.
    const sync = new Set(['ownerIdentity', 'shareLink', 'feed']);
    const guarded = Object.fromEntries(
        Object.entries(deps).map(([key, value]) => [key, typeof value === 'function' && !sync.has(key) ? guard(value as (...a: unknown[]) => unknown) : value])
    ) as unknown as McpDriveDeps;
    return { ...guarded, feed: deps.feed && { ...deps.feed, publish: guard(deps.feed.publish) } };
}

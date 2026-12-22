/**
 * E2E-only readiness hooks. Installed exclusively from `main.tsx`'s
 * `if (import.meta.env.MODE === 'e2e')` branch via a dynamic import, so this
 * module (and its `window.__journalE2E` global) never ships in the production
 * bundle. See src/globals.d.ts for the public type.
 *
 * The hooks read signals the app already maintains (bootProgress and the boot
 * splash) or draw a link card. The exceptions: the ignoreInvites switch, which
 * lasts until the page reloads, deleteFilesNamed, which the live tier's
 * teardown uses to remove what the sharing specs leave on an identity, and
 * subscribePeerPush / journalNotifications for the share push spec (#745), and
 * probePeerNote, which sends the requests of the sharing security check (#897) that
 * the other identity's server must refuse, and startAgentEval, which makes every
 * assistant proposal accept itself for the AI eval (#706), and markSharedWithMe,
 * which makes a local note read as shared with the identity (#947), and driveFiles and the MCP and
 * anonymous header reads, which show what the server holds and refuses for private notes (#1554).
 */
import type { DotYouClient, TargetDrive } from '@homebase-id/js-lib/core';
import { getBootError, getBootProgress, PHASE_PROGRESS, subscribeBootProgress } from '@/lib/bootProgress';
import { e2eSwitches } from './switches';

const E2E_ORIGINS = [
    'http://127.0.0.1:4173',
    'http://127.0.0.1:5174',
    'https://e2e.dotyou.cloud:4443',
];

// Progress is monotonic, so reaching db-ready's value means db-ready has fired.
// A boot error rejects instead, so the fixture reports it rather than timing out.
function waitForDbReady(): Promise<void> {
    return new Promise((resolve, reject) => {
        const settle = () => {
            const error = getBootError();
            if (!error && getBootProgress() < PHASE_PROGRESS['db-ready']) return;
            unsubscribe();
            if (error) reject(error);
            else resolve();
        };
        const unsubscribe = subscribeBootProgress(settle);
        settle();
    });
}

// The boot splash (src/components/layout/SplashScreen.tsx) is the only
// element in the app with role="progressbar" — its removal from the DOM is
// what "the main UI mounted" means in practice, since the splash is replaced
// by the real layout rather than transitioning through some other signal.
// Past BOOT_TIMEOUT_MS it becomes the "taking too long" screen, which is no
// more the main UI than the splash was.
function isSplashGone(): boolean {
    return document.querySelector('[role="progressbar"], [data-boot-stalled]') === null;
}

function waitForSplashGone(): Promise<void> {
    if (isSplashGone()) return Promise.resolve();
    return new Promise((resolve) => {
        const observer = new MutationObserver(() => {
            if (isSplashGone()) {
                observer.disconnect();
                resolve();
            }
        });
        observer.observe(document.body, { childList: true, subtree: true });
    });
}

async function ready(): Promise<void> {
    await waitForDbReady();
    await waitForSplashGone();
}

/** Draw a link card image (#434) the way publishing does; nothing is stored or uploaded. */
async function renderCard(...args: Parameters<JournalE2EHooks['renderCard']>): Promise<Blob> {
    const { renderCardImage } = await import('@/lib/share/cardImage');
    return renderCardImage(...args);
}

type SheetProps = { open: boolean; onOpenChange: (open: boolean) => void };

/** Renders `build` open over the app, outside the router; it removes itself once closed. */
async function mountOpen(build: (props: SheetProps) => import('react').ReactElement): Promise<void> {
    const { createRoot } = await import('react-dom/client');
    const host = document.body.appendChild(document.createElement('div'));
    const root = createRoot(host);
    const render = (open: boolean) =>
        root.render(
            build({
                open,
                onOpenChange: (next) => {
                    render(next);
                    if (!next) setTimeout(() => { root.unmount(); host.remove(); }, 500);
                },
            }),
        );
    render(true);
}

/** Opens an ActionSheet (#823) over the app, which no screen uses yet. */
async function showActionSheet(): Promise<void> {
    const [{ createElement }, { ActionSheet }, { Pencil, Share2, Trash2 }] = await Promise.all([
        import('react'),
        import('@/components/ui/action-sheet'),
        import('lucide-react'),
    ]);
    await mountOpen((props) =>
        createElement(ActionSheet, {
            ...props,
            title: 'Note actions',
            items: [
                { label: 'Rename', icon: Pencil, action: () => {} },
                { label: 'Share', icon: Share2, action: () => {} },
                { label: 'Delete', icon: Trash2, action: () => {}, variant: 'destructive' },
            ],
        }),
    );
}

/** Opens a bottom sheet (#823) with a body that scrolls and a text field in its footer, for the iOS Safari check. */
async function showSheet(): Promise<void> {
    const [{ createElement: h }, { Sheet, SheetBody, SheetContent, SheetFooter, SheetHeader, SheetTitle }, { Input }] = await Promise.all([
        import('react'),
        import('@/components/ui/sheet'),
        import('@/components/ui/input'),
    ]);
    const rows = Array.from({ length: 40 }, (_, i) => h('li', { key: i, className: 'py-3' }, `Row ${i + 1}`));
    await mountOpen((props) =>
        h(Sheet, props,
            h(SheetContent, { variant: 'bottom', 'aria-describedby': undefined },
                h(SheetHeader, null, h(SheetTitle, null, 'Sample sheet')),
                h(SheetBody, null, h('ul', null, rows)),
                h(SheetFooter, null, h(Input, { placeholder: 'Sheet field' })),
            ),
        ),
    );
}

/** True while an edit is still queued for, or being written to, PGlite (the document and the editor's search-index write). */
async function hasUnsavedEdits(): Promise<boolean> {
    const { PGliteProvider } = await import('@/lib/yjs/provider');
    const { hasPendingEditorWrites } = await import('@/lib/yjs/pendingEditorWrites');
    return PGliteProvider.hasUnpersistedUpdates() || hasPendingEditorWrites();
}

/** Resolves once PGlite has flushed everything it committed to IndexedDB (a commit returns before that). */
async function syncToDisk(): Promise<void> {
    const { getDatabase, flushToIndexedDb } = await import('@/lib/db/pglite');
    await getDatabase();
    await flushToIndexedDb();
}

/** Skip incoming invites until the page reloads, so a share arrives only through the shared pull (#732). */
function ignoreInvites(): void {
    e2eSwitches.ignoreInvites = true;
}

type AgentEvalEvent = ReturnType<JournalE2EHooks['takeAgentEvents']>[number];
const agentEvents: AgentEvalEvent[] = [];

/**
 * For the AI eval (#706), until the page reloads: loads `modelId` (timed), accepts every
 * assistant proposal as soon as it is shown, and records the agent loop's events and each turn's usage.
 */
async function startAgentEval(modelId: string): ReturnType<JournalE2EHooks['startAgentEval']> {
    const [{ initWebLLM, isModelCached }, { resolveModelId }, { activeEditor }, { pendingEdits, acceptEdit }, { pendingWrites, acceptWrite }] =
        await Promise.all([
            import('@/lib/webllm/engine'),
            import('@/lib/webllm/requirements'),
            import('@/lib/agent/activeEditor'),
            import('@/lib/agent/approveEdit'),
            import('@/lib/agent/approveWrite'),
        ]);
    const acceptNext = () =>
        queueMicrotask(() => {
            const open = activeEditor.get();
            const edit = open && pendingEdits.current(open.editor);
            if (edit) void acceptEdit(edit);
            const write = pendingWrites.current();
            if (write) void acceptWrite(write);
        });
    pendingEdits.subscribe(acceptNext);
    pendingWrites.subscribe(acceptNext);
    // A proposal carries the editor transaction, which can't leave the page.
    e2eSwitches.onAgentEvent = (event) =>
        agentEvents.push(event.type === 'proposal' ? { type: 'proposal', tool: event.proposal.tool, args: event.proposal.args } : event);
    e2eSwitches.onAgentUsage = ({ prompt_tokens, completion_tokens, extra }) =>
        agentEvents.push({
            type: 'usage',
            usage: {
                promptTokens: prompt_tokens,
                completionTokens: completion_tokens,
                prefillTokensPerS: extra.prefill_tokens_per_s,
                decodeTokensPerS: extra.decode_tokens_per_s,
            },
        });

    const loadedModelId = await resolveModelId(modelId);
    const cached = await isModelCached(loadedModelId);
    const start = performance.now();
    const loaded = await initWebLLM(undefined, modelId);
    return { loaded, loadMs: Math.round(performance.now() - start), loadedModelId, cached };
}

/** The agent events recorded since the last call (see startAgentEval). */
function takeAgentEvents(): AgentEvalEvent[] {
    return agentEvents.splice(0);
}

/** Half a year of version history for a note, then the daily prune (#1054); see JournalE2EHooks. */
async function seedSnapshotHistory(docId: string): Promise<void> {
    const { getDatabase } = await import('@/lib/db/pglite');
    const { runDailySnapshotPrune } = await import('@/lib/history/dailyPrune');
    const db = await getDatabase();
    const DAY = 86_400_000;
    const today = Math.floor(Date.now() / DAY) * DAY; // 00:00 UTC
    const rows: [string, number, number][] = []; // preview, created at, bytes
    for (let day = 2; day <= 21; day++) {
        for (const hour of [1, 2, 3]) rows.push([`day ${day}`, today - day * DAY + hour * 3_600_000, 512]);
    }
    for (let week = 5; week <= 24; week++) rows.push([`week ${week}`, today - week * 7 * DAY, 8 * 1024]);
    for (const [preview, createdAt, bytes] of rows) {
        await db.query(
            `INSERT INTO document_snapshots (doc_id, state_blob, state_vector, preview, word_count, created_at)
             VALUES ($1, $2, $3, $4, 2, $5)`,
            [docId, new Uint8Array(bytes), new Uint8Array(1), preview, new Date(createdAt)],
        );
    }
    await runDailySnapshotPrune();
}

/** The open note's id and its editor content as TipTap JSON. */
async function openNoteJSON(): ReturnType<JournalE2EHooks['openNoteJSON']> {
    const { activeEditor } = await import('@/lib/agent/activeEditor');
    const open = activeEditor.get();
    return open && { docId: open.docId, doc: open.editor.getJSON() };
}

/** Gives a note on this device an author other than the identity, as a note shared with it has (#947). */
function markSharedWithMe(docId: string, authorOdinId: string): Promise<void> {
    return patchLocalMetadata(docId, { authorOdinId });
}

/** Puts a note on the feed as far as its metadata goes, as a publish would leave it (#1416). */
function seedFeedPost(docId: string, feedPostId: string, feedSummary?: string): Promise<void> {
    return patchLocalMetadata(docId, { feedPostId, feedSummary });
}

/** Leaves an agent's share_note request on a local note, as the MCP's write would after a pull (#325). */
function seedShareRequest(docId: string, request: import('@/types').ShareRequest): Promise<void> {
    return patchLocalMetadata(docId, { shareRequest: request });
}

async function patchLocalMetadata(docId: string, patch: Partial<import('@/types').DocumentMetadata>): Promise<void> {
    const { getSearchIndexEntry, updateSearchIndexMetadata } = await import('@/lib/db');
    const entry = await getSearchIndexEntry(docId);
    if (!entry) throw new Error(`No note ${docId} on this device`);
    await updateSearchIndexMetadata(docId, entry.title, { ...entry.metadata, ...patch });
}

/**
 * Leaves exactly 6 unsynced items for Settings → Diagnostics (#800): three notes, a folder, an
 * image and a note delete. A note and the folder also carry an error; those two are in backoff, so a
 * sync pass leaves their messages alone.
 */
async function seedPendingSync(): Promise<void> {
    const { getDatabase } = await import('@/lib/db/pglite');
    const { upsertSearchIndex, upsertSyncRecord, createFolder, recordSyncError, savePendingImageUpload } =
        await import('@/lib/db');
    const { MAIN_FOLDER_ID } = await import('@/lib/homebase');
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const now = new Date().toISOString();

    // Start from an empty queue; the Main folder is unsynced on a fresh app, so mark it synced.
    await (await getDatabase()).exec('DELETE FROM sync_records; DELETE FROM sync_errors; DELETE FROM pending_image_uploads;');
    await upsertSyncRecord({ localId: MAIN_FOLDER_ID, entityType: 'folder', syncStatus: 'synced', remoteFileId: 'seeded-main-folder' });

    for (const [n, title] of [[1, 'Seeded note A'], [2, 'Seeded note B'], [3, 'Seeded note C']] as const) {
        await upsertSearchIndex({
            docId: id(n),
            title,
            plainTextContent: '',
            metadata: { title, folderId: MAIN_FOLDER_ID, timestamps: { created: now, modified: now }, excludeFromAI: false },
        });
        await upsertSyncRecord({ localId: id(n), entityType: 'note', syncStatus: 'pending' });
    }
    await createFolder(id(4), 'Seeded folder');
    await upsertSyncRecord({ localId: id(4), entityType: 'folder', syncStatus: 'pending' });
    await upsertSyncRecord({ localId: id(6), entityType: 'note', syncStatus: 'pending_delete', remoteFileId: 'seeded-remote-file' });
    await savePendingImageUpload({
        id: id(5),
        noteDocId: id(1),
        blobData: new Uint8Array([1, 2, 3]),
        contentType: 'image/png',
        status: 'pending',
        retryCount: 0,
        createdAt: now,
    });

    await recordSyncError(id(2), 'note', 'push', 'Request failed with status code 403');
    await recordSyncError(id(4), 'folder', 'push', 'Network Error');
    await (await getDatabase()).query(
        `UPDATE sync_errors SET next_retry_at = CURRENT_TIMESTAMP + INTERVAL '1 hour' WHERE resolved_at IS NULL`,
    );
}

/** The hermetic app can't push, so its Main folder stays unsynced; this leaves nothing for a sync to send (#1435). */
async function markSynced(): Promise<void> {
    const { upsertSyncRecord } = await import('@/lib/db');
    const { MAIN_FOLDER_ID } = await import('@/lib/homebase');
    await upsertSyncRecord({ localId: MAIN_FOLDER_ID, entityType: 'folder', syncStatus: 'synced', remoteFileId: 'seeded-main-folder' });
}

/**
 * Leaves only image uploads in a note already on the server, as an image added on this
 * device does (#874): one per entry of `images` (PNG bytes), in a note titled `title`.
 */
async function seedImageUploads(title: string, images: number[][]): Promise<void> {
    const { getDatabase } = await import('@/lib/db/pglite');
    const { upsertSearchIndex, upsertSyncRecord, savePendingImageUpload } = await import('@/lib/db');
    const { MAIN_FOLDER_ID } = await import('@/lib/homebase');
    const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
    const now = new Date().toISOString();

    await (await getDatabase()).exec('DELETE FROM sync_records; DELETE FROM sync_errors; DELETE FROM pending_image_uploads;');
    await upsertSyncRecord({ localId: MAIN_FOLDER_ID, entityType: 'folder', syncStatus: 'synced', remoteFileId: 'seeded-main-folder' });
    await upsertSearchIndex({
        docId: id(1),
        title,
        plainTextContent: '',
        metadata: { title, folderId: MAIN_FOLDER_ID, timestamps: { created: now, modified: now }, excludeFromAI: false },
    });
    await upsertSyncRecord({ localId: id(1), entityType: 'note', syncStatus: 'synced', remoteFileId: 'seeded-remote-note', versionTag: 'seeded-version' });
    for (const [i, bytes] of images.entries()) {
        await savePendingImageUpload({
            id: id(10 + i),
            noteDocId: id(1),
            blobData: new Uint8Array(bytes),
            contentType: 'image/png',
            status: 'pending',
            retryCount: 0,
            createdAt: now,
        });
    }
}

/** Adds a synced note in Main that is shared with two people, for the "Shared" pill's sheet (#828). */
async function seedCollaborativeNote(title: string): Promise<void> {
    const { upsertSearchIndex, upsertSyncRecord } = await import('@/lib/db');
    const { MAIN_FOLDER_ID } = await import('@/lib/homebase');
    const docId = '00000000-0000-4000-8000-000000000828';
    const now = new Date().toISOString();
    await upsertSearchIndex({
        docId,
        title,
        plainTextContent: '',
        metadata: {
            title,
            folderId: MAIN_FOLDER_ID,
            timestamps: { created: now, modified: now },
            excludeFromAI: false,
            isCollaborative: true,
            odinIds: ['sam.homebase.test', 'alex.homebase.test'],
            lastEditedBy: 'sam.homebase.test',
        },
    });
    await upsertSyncRecord({ localId: docId, entityType: 'note', syncStatus: 'synced', remoteFileId: 'seeded-remote-collab', versionTag: 'seeded-version' });
}

/** Adds folders of `count` notes each, in one statement per folder (#1219). */
async function seedFolders(folders: { name: string; count: number }[]): Promise<void> {
    const { getDatabase } = await import('@/lib/db/pglite');
    const { createFolder } = await import('@/lib/db');
    const { getNewId } = await import('@/lib/utils');
    const { formatGuidId } = await import('@homebase-id/js-lib/helpers');
    const db = await getDatabase();
    for (const { name, count } of folders) {
        const folderId = formatGuidId(getNewId());
        await createFolder(folderId, name);
        await db.query(
            `INSERT INTO search_index (doc_id, title, plain_text_content, metadata, updated_at)
             SELECT gen_random_uuid(), $2 || ' ' || i, 'Body of ' || $2 || ' ' || i,
                    jsonb_build_object('title', $2 || ' ' || i, 'folderId', $1::text, 'excludeFromAI', false,
                        'tags', CASE WHEN i % 3 = 0 THEN '["work","ideas"]'::jsonb ELSE '[]'::jsonb END,
                        'timestamps', jsonb_build_object('created', to_char(now() - i * interval '7 hours', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'),
                                                         'modified', to_char(now() - i * interval '7 hours', 'YYYY-MM-DD"T"HH24:MI:SS"Z"'))),
                    CURRENT_TIMESTAMP
             FROM generate_series(1, $3::int) AS i`,
            [folderId, name, count],
        );
    }
}

/** Runs the sync's image upload step once, as a full sync does after its pull and push. */
async function uploadPendingImages(): Promise<void> {
    const { SyncService } = await import('@/lib/homebase/SyncService');
    await new SyncService(await appClient(), { isOnline: true }).processPendingImageUploads();
}

/** Pushes one note as the sync's push does (#1540): the hermetic app's own sync stops at its failed pull. */
async function pushNote(docId: string): Promise<void> {
    const { SyncService } = await import('@/lib/homebase/SyncService');
    await new SyncService(await appClient(), { isOnline: true }).syncNote(docId);
}

/** Moves the older notes to the private drive now, as a sync that worked does (#1541); returns the progress Settings shows. */
async function moveNotesToZk(): ReturnType<JournalE2EHooks['moveNotesToZk']> {
    const [{ SyncService }, { getAppState }, { ZK_MOVE_KEY }] = await Promise.all([
        import('@/lib/homebase/SyncService'),
        import('@/lib/db'),
        import('@/lib/homebase/sync/zkMove'),
    ]);
    await new SyncService(await appClient(), { isOnline: true }).moveNotesToZk();
    return getAppState(ZK_MOVE_KEY);
}

/** A note's Yjs state on this device, as its synced jrnl_txt payload holds it (#1541). */
async function noteState(docId: string): Promise<number[]> {
    const [{ loadLocalYDoc }, { encodeStateAsUpdate }] = await Promise.all([import('@/lib/yjs/loadDoc'), import('yjs')]);
    const doc = await loadLocalYDoc(docId);
    if (!doc) throw new Error(`No note ${docId} on this device`);
    return Array.from(encodeStateAsUpdate(doc));
}

/** The signed-in identity's app client, built from the stored token like the app's own. */
async function appClient() {
    const { DotYouClient, ApiType } = await import('@homebase-id/js-lib/core');
    const { retrieveIdentity } = await import('@homebase-id/js-lib/auth');
    const { base64ToUint8Array } = await import('@homebase-id/js-lib/helpers');
    const { STORAGE_KEY_AUTH_TOKEN, STORAGE_KEY_SHARED_SECRET } = await import('@/lib/homebase/config');
    return new DotYouClient({
        api: ApiType.App,
        hostIdentity: retrieveIdentity()!,
        sharedSecret: base64ToUint8Array(localStorage.getItem(STORAGE_KEY_SHARED_SECRET)!),
        headers: { bx0900: localStorage.getItem(STORAGE_KEY_AUTH_TOKEN)! },
    });
}

type E2EDrive = 'journal' | 'private' | 'connector';

async function targetDrive(drive: E2EDrive) {
    const { JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE, JOURNAL_CONNECTOR_DRIVE } = await import('@/lib/homebase/config');
    return { journal: JOURNAL_DRIVE, private: JOURNAL_PRIVATE_DRIVE, connector: JOURNAL_CONNECTOR_DRIVE }[drive];
}

/** The files on `drive` with these unique ids, as the app's token finds them, a note's title read with its key (#1554). */
async function driveFiles(drive: E2EDrive, uniqueIds: string[]): ReturnType<JournalE2EHooks['driveFiles']> {
    const { queryBatch, getContentFromHeaderOrPayload } = await import('@homebase-id/js-lib/core');
    const [client, target] = await Promise.all([appClient(), targetDrive(drive)]);
    const { searchResults } = await queryBatch(
        client,
        { targetDrive: target, clientUniqueIdAtLeastOne: uniqueIds },
        { maxRecords: 100, includeMetadataHeader: true },
    );
    return Promise.all(searchResults.map(async (file) => ({
        uniqueId: file.fileMetadata.appData.uniqueId!,
        fileId: file.fileId,
        dataType: file.fileMetadata.appData.dataType,
        title: await getContentFromHeaderOrPayload<{ title?: string }>(client, target, file, true).then((content) => content?.title, () => undefined),
    })));
}

/** The HTTP status of a read of a file's header: 200, or what the server refused it with. */
async function headerStatus(client: Awaited<ReturnType<typeof appClient>>, drive: E2EDrive, fileId: string): Promise<number> {
    const { httpStatus } = await import('@/lib/homebase/httpStatus');
    const { alias } = await targetDrive(drive);
    return client.createAxiosClient().get(`/drives/${alias}/files/${fileId}/header`).then(
        (response) => response.status,
        (err: unknown) => {
            const status = httpStatus(err);
            if (status === undefined) throw err;
            return status;
        },
    );
}

let mcpKey: CryptoKey | undefined;
let mcpClient: Awaited<ReturnType<typeof appClient>> | undefined;

/** Starts a sign-in as the Journal MCP app, with its own grant (src/lib/agent/mcpApp.ts); returns the consent URL, which ends at /mcp/code. */
async function startMcpLogin(): Promise<string> {
    const [{ createEccPair, retrieveIdentity }, { buildAuthUrl }] = await Promise.all([
        import('@homebase-id/js-lib/auth'),
        import('@/lib/agent/mcpApp'),
    ]);
    const { publicKey, privateKey } = await createEccPair();
    mcpKey = privateKey;
    return buildAuthUrl(retrieveIdentity()!, `${location.origin}/mcp/code`, publicKey, 'Journal MCP (e2e)');
}

/** Finishes it with the `public_key` and `salt` /mcp/code was sent; the MCP's token stays in this page. */
async function finishMcpLogin(publicKey: string, salt: string): Promise<void> {
    const [{ finalizeAuthentication, retrieveIdentity }, { DotYouClient, ApiType }, { base64ToUint8Array }] = await Promise.all([
        import('@homebase-id/js-lib/auth'),
        import('@homebase-id/js-lib/core'),
        import('@homebase-id/js-lib/helpers'),
    ]);
    const identity = retrieveIdentity()!;
    const { clientAuthToken, sharedSecret } = await finalizeAuthentication(identity, mcpKey!, publicKey, salt);
    mcpClient = new DotYouClient({
        api: ApiType.App,
        hostIdentity: identity,
        sharedSecret: base64ToUint8Array(sharedSecret),
        headers: { bx0900: clientAuthToken },
    });
}

/** The status of the MCP token's read of a file's header (#1543): the server, not Journal, decides it. */
async function mcpReadHeader(drive: E2EDrive, fileId: string): Promise<number> {
    if (!mcpClient) throw new Error('finishMcpLogin first');
    return headerStatus(mcpClient, drive, fileId);
}

/** The status of an anonymous read of a file's header on `identity`. */
async function anonymousReadHeader(identity: string, drive: E2EDrive, fileId: string): Promise<number> {
    const { DotYouClient, ApiType } = await import('@homebase-id/js-lib/core');
    return headerStatus(new DotYouClient({ api: ApiType.Guest, hostIdentity: identity }), drive, fileId);
}

/** Records that the identity's server refused a share push, as a 400 on a drive without subscriptions does (#848). */
async function refuseSharePush(): Promise<void> {
    const { markShareNotificationsOff } = await import('@/lib/homebase/shareNotifications');
    markShareNotificationsOff((await appClient()).getHostIdentity());
}

/** Subscribes to `odinId`'s Journal peer push now, as the app's daily pass does (#743). */
async function subscribePeerPush(odinId: string): Promise<void> {
    const { PeerPushSubscriptionProvider } = await import('@/lib/homebase/PeerPushSubscriptionProvider');
    await new PeerPushSubscriptionProvider(await appClient()).subscribe(odinId);
}

/** The newest entries of the identity's notification list for Journal (#745). */
async function journalNotifications(): Promise<{ id: string; senderId: string; unread: boolean; typeId: string; tagId: string }[]> {
    const { GetNotifications } = await import('@homebase-id/js-lib/core');
    const { JOURNAL_APP_ID } = await import('@/lib/homebase/config');
    const { results } = await GetNotifications(await appClient(), JOURNAL_APP_ID, 100, undefined);
    return results.map(({ id, senderId, unread, options }) => ({ id, senderId, unread, typeId: options.typeId, tagId: options.tagId }));
}

/** The ids a peer update of one of this identity's notes addresses, and its stored ACL, from its server. */
async function noteHeader(docId: string, drive: 'journal' | 'private' = 'journal'): ReturnType<JournalE2EHooks['noteHeader']> {
    const { NotesDriveProvider } = await import('@/lib/homebase/NotesDriveProvider');
    const header = await new NotesDriveProvider(await appClient(), await targetDrive(drive)).getNote(docId, undefined, { decrypt: false });
    if (!header) return null;
    const acl = header.serverMetadata?.accessControlList;
    return {
        globalTransitId: header.fileMetadata.globalTransitId,
        versionTag: header.fileMetadata.versionTag,
        acl: acl && { odinIdList: acl.odinIdList, circleIdList: acl.circleIdList },
    };
}

/**
 * As this identity, reads and then patches another identity's note over peer with the
 * requests a collaborator's app sends (NotesDriveProvider.getNote and updateNote), and
 * reports what each got. The read reports PeerNoteFallback's status names. A patch that
 * goes through retitles the note to "Security probe". This identity may not hold the
 * note's key, so the patch is encrypted with a key of its own: a well-formed update,
 * which only the owner's access checks can refuse. On the private drive (#1656) the patch goes
 * through the note's share, with its real key when this identity can open it.
 */
/**
 * A note the provider reads as gone: `notfound` when the server has nothing for this identity, `gone`
 * when it answers with an ended share's deleted file, holding nothing of the note, and refuses the
 * note's body. Anything else is `leaked`.
 */
async function probeEndedShare(client: DotYouClient, authorOdinId: string, target: TargetDrive, docId: string): Promise<string> {
    const [{ getFileHeaderBytesOverPeerByUniqueId, getPayloadBytesOverPeer }, { httpStatus }, { PAYLOAD_KEY_CONTENT }] = await Promise.all([
        import('@homebase-id/js-lib/peer'),
        import('@/lib/homebase/httpStatus'),
        import('@/lib/homebase/config'),
    ]);
    const file = await getFileHeaderBytesOverPeerByUniqueId(client, authorOdinId, target, docId, { decrypt: false });
    if (!file) return 'notfound';
    const { appData, payloads } = file.fileMetadata;
    const body = await getPayloadBytesOverPeer(client, authorOdinId, target, file.fileId, PAYLOAD_KEY_CONTENT, { decrypt: false }).then(
        (payload) => (payload ? 'read' : 'refused'),
        (err: unknown) => ([403, 404].includes(httpStatus(err) ?? 0) ? 'refused' : `unknown: ${(err as Error).message}`),
    );
    const held = { content: appData.content, tags: appData.tags, groupId: appData.groupId, payloads };
    const empty = Object.values(held).every((value) => !value || value.length === 0);
    return empty && body === 'refused' ? 'gone' : `leaked ${JSON.stringify({ ...held, body })}`;
}

async function probePeerNote(
    ...[authorOdinId, docId, globalTransitId, versionTag, drive = 'journal']: Parameters<JournalE2EHooks['probePeerNote']>
): Promise<{ read: string; patch: string }> {
    const [{ NotesDriveProvider }, { classifyPeerFetchError }, { httpStatus }, { getRandom16ByteArray }, { COLLABORATIVE_FOLDER_ID }] = await Promise.all([
        import('@/lib/homebase/NotesDriveProvider'),
        import('@/lib/homebase/sync/peerNotes'),
        import('@/lib/homebase/httpStatus'),
        import('@homebase-id/js-lib/helpers'),
        import('@/lib/homebase/config'),
    ]);
    const [client, target] = await Promise.all([appClient(), targetDrive(drive)]);
    const provider = new NotesDriveProvider(client, target);
    const refused = (err: unknown) => `refused ${httpStatus(err) ?? 'without a response'}: ${(err as Error).message}`;

    let read: string;
    let header: Awaited<ReturnType<typeof provider.getNote>> = null;
    try {
        header = await provider.getNote(docId, authorOdinId, { decrypt: false });
        read = header ? 'read' : await probeEndedShare(client, authorOdinId, target, docId);
    } catch (err) {
        read = `${classifyPeerFetchError(err)} (${refused(err)})`;
    }

    const now = new Date().toISOString();
    const ownKey = { aesKey: getRandom16ByteArray(), iv: getRandom16ByteArray() };
    let patch: string;
    if (drive === 'private') {
        // Not updateNote: it reads the note first, so someone refused the read would never send the patch
        const [{ decryptKeyHeaderOverPeer, patchFile, SecurityGroupType }, { JOURNAL_FILE_TYPE, JOURNAL_DATA_TYPE }] = await Promise.all([
            import('@homebase-id/js-lib/core'),
            import('@/lib/homebase/config'),
        ]);
        try {
            const key = header ? await decryptKeyHeaderOverPeer(client, authorOdinId, target, header) : ownKey;
            const result = await patchFile(
                client,
                key,
                { locale: 'peer', file: { globalTransitId, targetDrive: target }, recipients: [authorOdinId], versionTag },
                {
                    versionTag,
                    allowDistribution: true,
                    appData: {
                        uniqueId: docId,
                        fileType: JOURNAL_FILE_TYPE,
                        dataType: JOURNAL_DATA_TYPE,
                        content: JSON.stringify({ title: 'Security probe', tags: [], isCollaborative: true, lastEditedBy: client.getHostIdentity() }),
                    },
                    isEncrypted: true,
                    accessControlList: { requiredSecurityGroup: SecurityGroupType.Owner },
                },
                [], undefined, undefined, undefined, { throughShare: true },
            );
            return { read, patch: `accepted (versionTag ${result?.newVersionTag})` };
        } catch (err) {
            return { read, patch: refused(err) };
        }
    }
    try {
        const result = await provider.updateNote(docId, '', versionTag, {
            title: 'Security probe',
            folderId: COLLABORATIVE_FOLDER_ID,
            timestamps: { created: now, modified: now },
            excludeFromAI: true,
            isCollaborative: true,
        }, authorOdinId, globalTransitId, undefined,
        // patchFile takes a plain key header too; updateNote's type only names the cached, encrypted one
        ownKey as unknown as Parameters<typeof provider.updateNote>[7]);
        patch = `accepted (versionTag ${result.versionTag})`;
    } catch (err) {
        patch = refused(err);
    }
    return { read, patch };
}

/**
 * Deletes the signed-in identity's folders (with their notes), notes and collaboration
 * invites whose name matches `namePattern`, straight on the server; returns the names.
 */
export async function deleteFilesNamed(namePattern: string): Promise<string[]> {
    const { queryBatch, getContentFromHeaderOrPayload, deleteFile, deleteFilesByGroupId } =
        await import('@homebase-id/js-lib/core');
    const { JOURNAL_DRIVE, JOURNAL_FILE_TYPE, FOLDER_FILE_TYPE, COLLABORATION_INVITE_FILE_TYPE } =
        await import('@/lib/homebase/config');
    const client = await appClient();
    const pattern = new RegExp(namePattern);
    const matches: { fileId: string; name: string; folderId?: string }[] = [];
    let cursorState: string | undefined;
    for (;;) {
        const page = await queryBatch(
            client,
            { targetDrive: JOURNAL_DRIVE, fileType: [JOURNAL_FILE_TYPE, FOLDER_FILE_TYPE, COLLABORATION_INVITE_FILE_TYPE] },
            { maxRecords: 100, cursorState, includeMetadataHeader: true },
        );
        for (const file of page.searchResults) {
            // A folder's content has `name`, a note's `title`, and an invite names its note in `noteTitle`.
            const content = await getContentFromHeaderOrPayload<{ name?: string; title?: string; noteTitle?: string }>(client, JOURNAL_DRIVE, file, true);
            const name = content?.name ?? content?.title ?? content?.noteTitle;
            if (!name || !pattern.test(name)) continue;
            const isFolder = file.fileMetadata.appData.fileType === FOLDER_FILE_TYPE;
            matches.push({ fileId: file.fileId, name, folderId: isFolder ? file.fileMetadata.appData.uniqueId : undefined });
        }
        if (page.searchResults.length < 100) break;
        cursorState = page.cursorState;
    }
    // Folders last: deleting one deletes its notes too.
    matches.sort((a, b) => Number(!!a.folderId) - Number(!!b.folderId));
    for (const { fileId, folderId } of matches) {
        if (folderId) await deleteFilesByGroupId(client, JOURNAL_DRIVE, [folderId]);
        await deleteFile(client, JOURNAL_DRIVE, fileId);
    }
    return matches.map(({ name }) => name);
}

if (E2E_ORIGINS.includes(location.origin)) {
    // Set by a spec's init script before the page loads (#905).
    e2eSwitches.sessionRestoreDelayMs = Number(localStorage.getItem('e2e-session-restore-delay-ms')) || 0;
    Object.defineProperty(window, '__journalE2E', {
        value: Object.freeze({ ready, renderCard, hasUnsavedEdits, showActionSheet, showSheet, syncToDisk, ignoreInvites, seedPendingSync, markSynced, seedImageUploads, seedCollaborativeNote, seedFolders, uploadPendingImages, pushNote, moveNotesToZk, noteState, refuseSharePush, deleteFilesNamed, subscribePeerPush, journalNotifications, noteHeader, probePeerNote, driveFiles, startMcpLogin, finishMcpLogin, mcpReadHeader, anonymousReadHeader, startAgentEval, takeAgentEvents, openNoteJSON, markSharedWithMe, seedShareRequest, seedFeedPost, seedSnapshotHistory }),
        writable: false,
        configurable: false,
        enumerable: false,
    });
}

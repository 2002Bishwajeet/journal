import { existsSync, readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import {
    test,
    expect,
    waitForAppReady,
    withFencedPage,
    LIVE_OWNER_PASSWORD_FILE,
    LIVE_PEER_PASSWORD_FILE,
    LIVE_OUTSIDER_PASSWORD_FILE,
    SIGNED_OUT,
} from '../fixtures';
import {
    activeEditor,
    createNote,
    openNote,
    openSettingsSection,
    selectFolder,
    setFolderAgentAccess,
    shareNotePublicly,
    typeInEditor,
    waitForNoteSaved,
} from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';
import { makeSolidPng } from '../support/png';
import { addToShare, openShareDialog, saveShare, shareDialog, shareRole, stopSharing } from '../support/shareDialog';

// #1554: private notes on the zero-knowledge drive (#1535), end to end on a real Homebase server.
// 1. The owner turns on private notes: one more sign-in, with the app's ZK key.
// 2. Notes made before that (one with an image) move to the private drive (#1541); the old files go.
// 3. A private note made public gets a copy on the journal drive that anyone reads; its ZK file stays refused.
// 4. A private note shared with the peer through Private Share (#1542): read and edited both ways.
// 5. An MCP token reads the connector drive's copies, and the server refuses it the rest (#1543).
// 6. A person named as Editor on a private note, then Viewer, then removed (#1656).
// Every refusal is the server's, asserted on the HTTP status. Docker tier only (liveSharing needs
// the peer ci-bootstrap.ts sets up). The last live spec to run: the three identities stay opted in.

type Drive = 'journal' | 'private' | 'connector';
const hooks = (page: Page) => ({
    files: (drive: Drive, uniqueIds: string[]) =>
        page.evaluate(([d, ids]) => window.__journalE2E!.driveFiles(d, ids), [drive, uniqueIds] as const),
    mcpRead: (drive: Drive, fileId: string) =>
        page.evaluate(([d, id]) => window.__journalE2E!.mcpReadHeader(d, id), [drive, fileId] as const),
});

// src/lib/homebase/config.ts's, which reads import.meta.env that Playwright's Node has not got
const PUBLIC_COPY_DATA_TYPE = 726;
const AGENT_GRANTS_UNIQUE_ID = '17c711ea-6c10-49c9-a9e0-1a3acf329e1c';
const CONNECTOR_STATE_UNIQUE_ID = '1c0962d6-3c77-4118-852a-705cbf0015b6';
const REFUSED = [403, 404];

/** The `/:folderId/:noteId` route's note id: the note's uniqueId on the drive. */
const noteId = (page: Page) => new URL(page.url()).pathname.split('/').filter(Boolean)[1];
/** A uniqueId as the server writes it or as the route does. */
const plainId = (id: string) => id.replace(/-/g, '').toLowerCase();

/** Reload until `check` passes: a reload runs the app's sync, and nothing else signals that new data arrived. */
async function reloadUntil(page: Page, check: () => Promise<void>, timeout = 120_000): Promise<void> {
    await expect(async () => {
        await page.reload();
        await waitForAppReady(page);
        await check();
    }).toPass({ timeout });
}

const noteRow = (page: Page, title: string) => page.getByTestId('note-row').filter({ hasText: title });
const sharedWithMe = (page: Page) => page.getByRole('button', { name: /Shared with me/ });

/**
 * Clicks through the identity's consent pages until the page is back on the app. The console asks
 * for the password when its session has lapsed, before it creates the private drive (the extend-permissions page),
 * and again before it hands over the private drives' key.
 * Then drops the console's cookie, which would ride on the app's /api/v2 calls on this shared site (ci-bootstrap.ts).
 */
async function consent(page: Page, identity: string, passwordFile: string): Promise<void> {
    await page.waitForURL((url) => url.hostname === identity, { timeout: 30_000 });
    const appOrigin = new URL(test.info().project.use.baseURL!).origin;
    await expect(async () => {
        if (new URL(page.url()).hostname === identity) {
            const reenter = page.getByRole('link', { name: 'Enter your password' });
            const password = page.getByRole('textbox', { name: 'Password' });
            if (await reenter.isVisible()) {
                await reenter.click();
                await password.waitFor({ timeout: 10_000 });
            }
            const login = existsSync(passwordFile) && (await password.isVisible());
            if (login) await password.fill(readFileSync(passwordFile, 'utf8'));
            await page.getByRole('button', { name: /^(Allow|Next|Login)$/i }).first().click({ timeout: 5_000 });
            // One password submit at a time: a second while the first is in flight leaves the console
            // with a key that doesn't match its cookie, and its pages fail ("App registration not found")
            if (login) await expect(password).toBeHidden({ timeout: 30_000 });
        }
        const url = new URL(page.url());
        expect(url.origin === appOrigin && !url.pathname.startsWith('/auth')).toBe(true);
    }).toPass({ timeout: 120_000 });
    await assertTestOrigin(page);
    await page.context().clearCookies({ name: 'DY0810' });
}

/** Turns on private notes from the note list's banner, and waits until this device holds the drive's key. */
async function turnOnPrivateNotes(page: Page, identity: string, passwordFile: string): Promise<void> {
    // An earlier spec can leave the page on a share page, which has no note list
    await page.goto('/');
    await assertTestOrigin(page);
    await waitForAppReady(page);
    await page.getByRole('status').getByRole('button', { name: 'Make your notes private' }).click({ timeout: 30_000 });
    await page.getByRole('dialog').getByRole('button', { name: 'Turn on' }).click();
    await consent(page, identity, passwordFile);
    expect(await page.evaluate((id) => localStorage.getItem(`journal-zk-opt-in:${id.toLowerCase()}`), identity)).toBe('1');
    // The first calls back on the app ran with the console's cookie: a reload refreshes the drive keys without it
    await reloadUntil(page, async () => {
        await page.getByRole('button', { name: 'Settings' }).click();
        const dialog = page.getByRole('dialog');
        await openSettingsSection(dialog, 'Account');
        await expect(dialog.getByText("On. Only your devices hold the key to your private notes.")).toBeVisible({ timeout: 10_000 });
    });
    await page.reload();
    await waitForAppReady(page);
}

// The second test needs the private notes the first one turned on
test.describe.configure({ mode: 'serial' });

const stamp = Date.now();
const seeded = [
    { title: `ZK image ${stamp}`, body: `Before private notes, with an image ${stamp}` },
    { title: `ZK plain ${stamp}`, body: `Before private notes ${stamp}` },
    { title: `ZK public ${stamp}`, body: `Made public later ${stamp}` },
];
const shared = { title: `Private share ${stamp}`, body: `Private body ${stamp}` };
const peerSentence = ` Peer was here ${stamp}.`;
const ownerSentence = ` Owner answered ${stamp}.`;

test('private notes on the ZK drive: opt in, move, public copy, Private Share and the MCP boundary', async ({ liveRun, liveSharing, browser }) => {
    // Three sign-ins, a move of every note on the identity, and hand-offs across two Homebase hosts
    test.setTimeout(900_000);
    const { owner, peer, circleName } = liveSharing;
    const page = owner.page;
    const files = hooks(page);
    const ids: string[] = [];

    await test.step('seed notes on the journal drive, one with an image', async () => {
        await selectFolder(page, liveRun.folderName);
        for (const [i, note] of seeded.entries()) {
            await createNote(page, note);
            ids.push(noteId(page));
            if (i > 0) continue;
            const chooser = page.waitForEvent('filechooser');
            await page.getByRole('button', { name: 'Add Image' }).click();
            await (await chooser).setFiles({ name: 'photo.png', mimeType: 'image/png', buffer: makeSolidPng(800, 600, [40, 120, 200]) });
            await expect(page.getByText('Uploading…')).toBeVisible({ timeout: 10_000 });
            await expect(page.getByText('Uploading…')).toBeHidden({ timeout: 30_000 });
            await expect(page.getByText('Upload failed')).not.toBeVisible();
        }
        await expect.poll(async () => (await files.files('journal', ids)).length, { timeout: 60_000 }).toBe(seeded.length);
    });

    await test.step('turn on private notes: the app gets the private drive', async () => {
        await turnOnPrivateNotes(page, owner.identity, LIVE_OWNER_PASSWORD_FILE);
    });

    // A note's file on the private drive, by its uniqueId
    const zkFileId: Record<string, string> = {};
    const zkFile = (id: string) => zkFileId[plainId(id)];
    await test.step('the older notes move to the private drive and read back; the old files are gone', async () => {
        // The move runs after each sync that worked, one note at a time, every note on the identity
        await expect.poll(async () => (await files.files('journal', ids)).length, { timeout: 300_000, intervals: [5_000] }).toBe(0);
        const moved = await files.files('private', ids);
        // Each title read with the private drive's key
        expect(moved.map((f) => f.title).sort()).toEqual(seeded.map((n) => n.title).sort());
        for (const file of moved) zkFileId[plainId(file.uniqueId)] = file.fileId;

        await selectFolder(page, liveRun.folderName);
        for (const note of seeded) await expect(noteRow(page, note.title)).toBeVisible();
        await openNote(page, seeded[0].title);
        await expect(activeEditor(page)).toContainText(seeded[0].body);
        // Its image now lives on the private drive, under the copy's fileId
        const image = activeEditor(page).locator('.image-node img').last();
        await expect.poll(() => image.evaluate((el) => (el as HTMLImageElement).naturalWidth), { timeout: 30_000 }).toBeGreaterThan(0);
    });

    await test.step('a public private note: anyone reads its copy, nobody its ZK file', async () => {
        const [, , publicNote] = seeded;
        const publicId = ids[2];
        const shareUrl = await shareNotePublicly(page, publicNote.title);
        let copyFileId = '';
        await expect.poll(async () => {
            const copy = (await files.files('journal', [publicId])).find((f) => f.dataType === PUBLIC_COPY_DATA_TYPE);
            copyFileId = copy?.fileId ?? '';
            return copy?.title;
        }, { timeout: 60_000 }).toBe(publicNote.title);

        await withFencedPage(browser, SIGNED_OUT, async (anon) => {
            await anon.goto(shareUrl);
            await assertTestOrigin(anon);
            await expect(anon.getByRole('heading', { level: 1, name: publicNote.title })).toBeVisible({ timeout: 15_000 });
            await expect(anon.getByRole('article')).toContainText(publicNote.body);
            await anon.waitForFunction(() => window.__journalE2E !== undefined);
            const read = (drive: Drive, fileId: string) =>
                anon.evaluate(([id, d, f]) => window.__journalE2E!.anonymousReadHeader(id, d, f), [owner.identity, drive, fileId] as const);
            expect(await read('journal', copyFileId)).toBe(200);
            expect(REFUSED).toContain(await read('private', zkFile(publicId)));
        }, [`https://${owner.identity}`]);
    });

    await test.step('a private note shared with the peer: read and edited both ways, then unshared', async () => {
        await turnOnPrivateNotes(peer.page, peer.identity, LIVE_PEER_PASSWORD_FILE);
        await selectFolder(page, liveRun.folderName);
        await createNote(page, shared);
        await waitForNoteSaved(page);
        const sharedId = noteId(page);
        await expect.poll(async () => (await files.files('private', [sharedId])).length, { timeout: 60_000 }).toBe(1);

        await openShareDialog(page, shared.title);
        await addToShare(page, circleName);
        await expect(shareDialog(page)).toContainText("It doesn't take back what they've already opened.");
        await saveShare(page);
        // The circle's key was sealed to the peer: no "turn on private notes" warning
        await expect(page.getByText(/once they turn on private notes/)).toHaveCount(0);

        await reloadUntil(peer.page, async () => {
            await sharedWithMe(peer.page).click({ timeout: 5_000 });
            await expect(noteRow(peer.page, shared.title)).toBeVisible({ timeout: 5_000 });
        });
        await noteRow(peer.page, shared.title).click();
        await expect(activeEditor(peer.page)).toContainText(shared.body, { timeout: 30_000 });
        await typeInEditor(peer.page, peerSentence);
        await waitForNoteSaved(peer.page);

        await reloadUntil(page, () => expect(activeEditor(page)).toContainText(peerSentence.trim(), { timeout: 5_000 }));
        await typeInEditor(page, ownerSentence);
        await waitForNoteSaved(page);

        await reloadUntil(peer.page, () => expect(activeEditor(peer.page)).toContainText(ownerSentence.trim(), { timeout: 5_000 }));

        await stopSharing(page, shared.title);
        await expect(noteRow(page, shared.title)).toBeVisible();
        await reloadUntil(peer.page, async () => {
            if (await sharedWithMe(peer.page).isVisible()) await sharedWithMe(peer.page).click();
            await expect(noteRow(peer.page, shared.title)).toHaveCount(0, { timeout: 5_000 });
        });
    });

    await test.step('an MCP token reads connector copies; the server refuses it the journal and private drives', async () => {
        // The app's grant on the connector drive, asked for once in Settings → Agent access
        await page.getByRole('button', { name: 'Settings' }).click();
        const dialog = page.getByRole('dialog');
        await openSettingsSection(dialog, 'Agent access');
        const allow = dialog.getByRole('link', { name: 'Allow' });
        if (await allow.waitFor({ timeout: 15_000 }).then(() => true, () => false)) {
            await allow.click();
            await consent(page, owner.identity, LIVE_OWNER_PASSWORD_FILE);
            await page.reload();
            await waitForAppReady(page);
        } else {
            await page.keyboard.press('Escape');
        }
        await selectFolder(page, liveRun.folderName);
        await setFolderAgentAccess(page, liveRun.folderName, 'read');

        // The app copies the granted notes to the connector drive a second after the grant changes (or a
        // sync ends): no reloads, which would cut that pass off every time
        const granted = ids[1];
        let copyFileId = '';
        let grants = '';
        let mirrorState = '';
        await expect(async () => {
            const [copy] = await files.files('connector', [granted]);
            expect(copy).toBeDefined();
            copyFileId = copy.fileId;
            // The pass saves its state after the copies
            const journal = await files.files('journal', [AGENT_GRANTS_UNIQUE_ID, CONNECTOR_STATE_UNIQUE_ID]);
            const fileOf = (uniqueId: string) => journal.find((f) => plainId(f.uniqueId) === plainId(uniqueId))?.fileId;
            grants = fileOf(AGENT_GRANTS_UNIQUE_ID)!;
            mirrorState = fileOf(CONNECTOR_STATE_UNIQUE_ID)!;
            expect(grants && mirrorState).toBeTruthy();
        }).toPass({ timeout: 180_000, intervals: [2_000] });

        // Sign in as the Journal MCP, with its own grant, in a second tab; the token stays in the first
        const authUrl = await page.evaluate(() => window.__journalE2E!.startMcpLogin());
        const consentPage = await page.context().newPage();
        try {
            await consentPage.goto(authUrl);
            await consent(consentPage, owner.identity, LIVE_OWNER_PASSWORD_FILE);
            const finalize = new URL(consentPage.url());
            expect(finalize.pathname).toBe('/mcp/code');
            const [publicKey, salt] = [finalize.searchParams.get('public_key')!, finalize.searchParams.get('salt')!];
            await page.evaluate(([k, s]) => window.__journalE2E!.finishMcpLogin(k, s), [publicKey, salt] as const);
        } finally {
            await consentPage.close();
        }

        expect(await files.mcpRead('connector', copyFileId)).toBe(200);
        // The same note on the private drive, and the encrypted Owner-only files on the journal drive
        expect(REFUSED).toContain(await files.mcpRead('private', zkFile(granted)));
        expect(REFUSED).toContain(await files.mcpRead('journal', grants));
        expect(REFUSED).toContain(await files.mcpRead('journal', mirrorState));
    });
});

test('a person named as Editor on a private note edits it; the server refuses everyone it is not shared with', async ({ liveRun, liveSharing }) => {
    // A sign-in, hand-offs across three Homebase hosts, and a minute for each write that must not land
    test.setTimeout(900_000);
    const { owner, peer, outsider } = liveSharing;
    const page = owner.page;
    const named = { title: `Named editor ${stamp}`, body: `Named body ${stamp}` };
    const control = { title: `Outsider editor ${stamp}`, body: `Control body ${stamp}` };
    const sentences = { peer: ` Named peer was here ${stamp}.`, owner: ` Owner replied ${stamp}.` };

    const header = (id: string) => page.evaluate((docId) => window.__journalE2E!.noteHeader(docId, 'private'), id);
    /** The note's header once the owner's app has pushed what it had left: a stale versionTag would be refused as a conflict. */
    const settled = async (id: string) => {
        let last = await header(id);
        await expect(async () => {
            const before = last?.versionTag;
            await page.waitForTimeout(10_000);
            last = await header(id);
            expect(last?.versionTag).toBe(before);
        }).toPass({ timeout: 120_000 });
        return last!;
    };
    const probe = async (who: Page, id: string) => {
        const { globalTransitId, versionTag } = await settled(id);
        expect(globalTransitId, 'the note has a globalTransitId to address a peer update by').toBeTruthy();
        const result = await who.evaluate(
            ([author, docId, transitId, tag]) => window.__journalE2E!.probePeerNote(author, docId, transitId, tag, 'private'),
            [owner.identity, id, globalTransitId!, versionTag] as const,
        );
        test.info().annotations.push({ type: 'private drive probe', description: JSON.stringify(result) });
        return { ...result, versionTag };
    };
    /** A refused peer update shows nowhere: a minute later the note is still the version that was probed. */
    const expectNotWritten = async (id: string, versionTag: string) => {
        await page.waitForTimeout(60_000);
        expect((await header(id))?.versionTag, 'a patch went through').toBe(versionTag);
    };
    // `gone`: the server answers a share that ended with an empty deleted file, and refuses the body
    const REFUSED_READ = /^(notfound|gone)$|refused 40[34]/;

    const ids = { named: '', control: '' };
    await test.step('the owner names the peer as Editor, and the outsider as Editor of another note', async () => {
        await turnOnPrivateNotes(outsider.page, outsider.identity, LIVE_OUTSIDER_PASSWORD_FILE);
        await page.reload();
        await waitForAppReady(page);
        await selectFolder(page, liveRun.folderName);
        for (const [key, note, person] of [['control', control, outsider], ['named', named, peer]] as const) {
            await createNote(page, note);
            await waitForNoteSaved(page);
            ids[key] = noteId(page);
            await expect.poll(async () => (await hooks(page).files('private', [ids[key]])).length, { timeout: 60_000 }).toBe(1);
            await openShareDialog(page, note.title);
            await addToShare(page, person.identity, 'Editor');
            await expect(shareRole(page, person.identity)).toHaveValue('editor');
            await saveShare(page);
            await expect(page.getByText(/once they turn on private notes/)).toHaveCount(0);
        }
    });

    await test.step('both edit it', async () => {
        await reloadUntil(peer.page, async () => {
            await sharedWithMe(peer.page).click({ timeout: 5_000 });
            await expect(noteRow(peer.page, named.title)).toBeVisible({ timeout: 5_000 });
        });
        await noteRow(peer.page, named.title).click();
        await expect(activeEditor(peer.page)).toContainText(named.body, { timeout: 30_000 });
        await expect(activeEditor(peer.page)).toHaveAttribute('contenteditable', 'true');
        await typeInEditor(peer.page, sentences.peer);
        await waitForNoteSaved(peer.page);

        await reloadUntil(page, () => expect(activeEditor(page)).toContainText(sentences.peer.trim(), { timeout: 5_000 }));
        await typeInEditor(page, sentences.owner);
        await waitForNoteSaved(page);
        await reloadUntil(peer.page, () => expect(activeEditor(peer.page)).toContainText(sentences.owner.trim(), { timeout: 5_000 }));
    });

    await test.step('after the peer\'s edit, the outsider is refused a read and a write of it', async () => {
        const result = await probe(outsider.page, ids.named);
        expect(result.read).toMatch(REFUSED_READ);
        await expectNotWritten(ids.named, result.versionTag);

        // The same requests work on the note the outsider does edit, so the refusal was this note's
        const allowed = await probe(outsider.page, ids.control);
        expect(allowed.read).toBe('read');
        await expect.poll(async () => (await header(ids.control))?.versionTag, { timeout: 60_000 }).not.toBe(allowed.versionTag);
    });

    await test.step('changed to Viewer, the peer still reads it and is refused a write', async () => {
        await openShareDialog(page, named.title);
        await shareRole(page, peer.identity).selectOption('viewer');
        await saveShare(page);

        const result = await probe(peer.page, ids.named);
        expect(result.read).toBe('read');
        await expectNotWritten(ids.named, result.versionTag);
    });

    await test.step('removed, the peer is refused a read and a write', async () => {
        await openShareDialog(page, named.title);
        await shareRole(page, peer.identity).selectOption('remove');
        await saveShare(page);

        const result = await probe(peer.page, ids.named);
        expect(result.read).toMatch(REFUSED_READ);
        await expectNotWritten(ids.named, result.versionTag);
    });
});

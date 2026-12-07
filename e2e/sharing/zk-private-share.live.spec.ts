import { existsSync, readFileSync } from 'node:fs';
import type { Page } from '@playwright/test';
import { test, expect, waitForAppReady, LIVE_OWNER_PASSWORD_FILE, LIVE_PEER_PASSWORD_FILE } from '../fixtures';
import { activeEditor, createNote, selectFolder, typeInEditor, waitForNoteSaved } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';
import { addToShare, openShareDialog, saveShare, shareDialog, stopSharing } from '../support/shareDialog';

// #1542: a private note (on the zero-knowledge drive) shared with a circle through Private Share.
// Both identities turn on private notes first, the peer before the owner shares, so the circle's
// key has a drive of the peer's to be sealed to. Then: the peer reads and edits it, the owner sees
// that and edits back, the peer sees the owner's edit, and the owner stops sharing. Docker tier
// only: the liveSharing fixture needs the peer ci-bootstrap.ts sets up.

const ZK_SWITCH = 'e2e-zk-private-notes';

/** Reload until `check` passes: a reload runs the app's sync pull, and nothing else signals that new data arrived. */
async function reloadUntil(page: Page, check: () => Promise<void>): Promise<void> {
    await expect(async () => {
        await page.reload();
        await waitForAppReady(page);
        await check();
    }).toPass({ timeout: 120_000 });
}

const noteRow = (page: Page, title: string) => page.getByTestId('note-row').filter({ hasText: title });
const sharedWithMe = (page: Page) => page.getByRole('button', { name: /Shared with me/ });

/** Turns on private notes from the note list's banner: one more sign-in, through the owner console's consent pages. */
async function turnOnPrivateNotes(page: Page, identity: string, passwordFile: string): Promise<void> {
    await assertTestOrigin(page);
    await page.evaluate((key) => localStorage.setItem(key, '1'), ZK_SWITCH);
    await page.reload();
    await waitForAppReady(page);
    await page.getByRole('status').getByRole('button', { name: 'Turn on' }).click();
    await page.waitForURL((url) => url.hostname === identity, { timeout: 30_000 });
    const appOrigin = new URL(test.info().project.use.baseURL!).origin;
    await expect(async () => {
        if (new URL(page.url()).hostname === identity) {
            // The consent page asks for the password again before it hands over the private drives' key
            const reenter = page.getByRole('link', { name: 'Enter your password' });
            const password = page.getByRole('textbox', { name: 'Password' });
            if (await reenter.isVisible()) {
                await reenter.click();
                await password.waitFor({ timeout: 10_000 });
            }
            // The console's session has lapsed: it asks for the password first
            if (existsSync(passwordFile) && (await password.isVisible())) await password.fill(readFileSync(passwordFile, 'utf8'));
            await page.getByRole('button', { name: /^(Allow|Next|Login)$/i }).first().click({ timeout: 5_000 });
        }
        const url = new URL(page.url());
        expect(url.origin === appOrigin && !url.pathname.startsWith('/auth')).toBe(true);
    }).toPass({ timeout: 120_000 });
    await assertTestOrigin(page);
    // The console's cookie would ride on the app's /api/v2 calls on this shared site (see ci-bootstrap.ts)
    await page.context().clearCookies({ name: 'DY0810' });
    await waitForAppReady(page);
    expect(await page.evaluate((id) => localStorage.getItem(`journal-zk-opt-in:${id.toLowerCase()}`), identity)).toBe('1');
}

const stamp = Date.now();
const title = `Private share ${stamp}`;
const body = `Private body ${stamp}`;
const peerSentence = ` Peer was here ${stamp}.`;
const ownerSentence = ` Owner answered ${stamp}.`;

// Off until #1554: on the pinned server the sign-in succeeds, but the app's token then gets 400 on
// the private drive's query-batch and 403 on its uploads, so no private note saves, shared or not.
test.fixme('a private note shared with a circle: read and edited both ways, then unshared', async ({ liveRun, liveSharing }) => {
    // Two sign-ins and every hand-off crosses two Homebase hosts
    test.setTimeout(600_000);
    const { owner, peer, circleName } = liveSharing;
    try {
        // 1. Both turn on private notes, the peer first
        await turnOnPrivateNotes(peer.page, peer.identity, LIVE_PEER_PASSWORD_FILE);
        await turnOnPrivateNotes(owner.page, owner.identity, LIVE_OWNER_PASSWORD_FILE);
        await selectFolder(owner.page, liveRun.folderName);

        // 2. A new note is a private one; the owner shares it with the circle, as editors
        await createNote(owner.page, { title, body });
        await waitForNoteSaved(owner.page);
        await openShareDialog(owner.page, title);
        await addToShare(owner.page, circleName);
        await expect(shareDialog(owner.page)).toContainText("It doesn't take back what they've already opened.");
        await saveShare(owner.page);
        // The circle's key was sealed to the peer: no "turn on private notes" warning
        await expect(owner.page.getByText(/once they turn on private notes/)).toHaveCount(0);

        // 3. The peer finds it under "Shared with me", reads it and edits it
        await reloadUntil(peer.page, async () => {
            await sharedWithMe(peer.page).click({ timeout: 5_000 });
            await expect(noteRow(peer.page, title)).toBeVisible({ timeout: 5_000 });
        });
        await noteRow(peer.page, title).click();
        await expect(activeEditor(peer.page)).toContainText(body, { timeout: 30_000 });
        await typeInEditor(peer.page, peerSentence);
        await waitForNoteSaved(peer.page);

        // 4. The owner sees the peer's sentence, and edits back
        await reloadUntil(owner.page, () =>
            expect(activeEditor(owner.page)).toContainText(peerSentence.trim(), { timeout: 5_000 }));
        await typeInEditor(owner.page, ownerSentence);
        await waitForNoteSaved(owner.page);

        // 5. The peer sees the owner's sentence
        await reloadUntil(peer.page, () =>
            expect(activeEditor(peer.page)).toContainText(ownerSentence.trim(), { timeout: 5_000 }));

        // 6. The owner stops sharing: the note leaves the peer's list
        await stopSharing(owner.page, title);
        await expect(noteRow(owner.page, title)).toBeVisible();
        await reloadUntil(peer.page, async () => {
            if (await sharedWithMe(peer.page).isVisible()) await sharedWithMe(peer.page).click();
            await expect(noteRow(peer.page, title)).toHaveCount(0, { timeout: 5_000 });
        });
    } finally {
        // liveRun's page is shared with the specs that run after this one: they make journal-drive notes
        await owner.page.evaluate((key) => localStorage.removeItem(key), ZK_SWITCH);
    }
});

import type { Page } from '@playwright/test';
import { BlogConfig } from '@homebase-id/js-lib/public';
import { test, expect, waitForAppReady } from '../fixtures';
import { createFolder, createNote, foldersNav, screenshotInBothThemes, selectFolder } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';
import { PEOPLE_KEYS, serveSecurityContext } from '../support/securityContext';
import { accessOption, openShareDialog, shareDialog } from '../support/shareDialog';

// #1593: the Share Note dialog in two lanes, who can open the note and your feed, in each state
// the issue lists: private, shared with people, public and on the feed, and the limits (a private
// note's readable copy, a missing grant for people, the feed's first-post permission). Hermetic:
// shared state is seeded, and the limits come from a security context served here.

const IDENTITY = 'e2e-owner.homebase.test';
const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

/** The dialog at 1280 and the bottom sheet at 390, light and dark. */
async function shoot(page: Page, state: string) {
  await page.setViewportSize(DESKTOP);
  await expect(shareDialog(page)).toBeVisible();
  await screenshotInBothThemes(page, (theme) => `share-lanes-${state}-${theme}-1280.png`);
  await page.setViewportSize(PHONE);
  const sheet = shareDialog(page);
  await expect(sheet).toBeVisible();
  await sheet.evaluate((el) => Promise.all(el.getAnimations({ subtree: true }).map((a) => a.finished)));
  expect(await sheet.evaluate((el) => el.scrollWidth - el.clientWidth), 'the sheet scrolls sideways').toBeLessThanOrEqual(0);
  await screenshotInBothThemes(page, (theme) => `share-lanes-${state}-${theme}-390.png`);
  await page.setViewportSize(DESKTOP);
}

test('private: only you can open it, and it is not on the feed', async ({ app }) => {
  await assertTestOrigin(app);
  await serveSecurityContext(app, PEOPLE_KEYS, [BlogConfig.PublicChannelDrive]);
  await app.setViewportSize(DESKTOP);
  const title = `Lanes private ${Date.now()}`;
  await createNote(app, { title, body: 'Only for me.' });
  await openShareDialog(app, title);
  const dialog = shareDialog(app);
  await expect(accessOption(app, 'Only you')).toBeChecked();
  await expect(dialog.getByText(`Only you can open “${title}”.`)).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Your feed' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Publish to feed' })).toBeEnabled();
  await shoot(app, 'private');
});

test('people: the People row is open with who has access, and other rows say what switching costs', async ({ app }) => {
  await assertTestOrigin(app);
  await serveSecurityContext(app, PEOPLE_KEYS, [BlogConfig.PublicChannelDrive]);
  await app.setViewportSize(DESKTOP);
  await app.evaluate(() => window.__journalE2E!.seedCollaborativeNote('Team plan'));
  await foldersNav(app).getByRole('button', { name: 'Main', exact: true }).click();
  await openShareDialog(app, 'Team plan');
  const dialog = shareDialog(app);
  await expect(accessOption(app, 'People you choose')).toBeChecked();
  await expect(dialog.getByRole('list', { name: 'People with access' })).toContainText('sam.homebase.test');
  await expect(dialog.getByRole('button', { name: 'Copy link for them' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Publish to feed' })).toBeEnabled();
  await shoot(app, 'people');

  // Picking another row says what it removes before anything changes
  await accessOption(app, 'Anyone with the link').check();
  await expect(dialog.getByText('Switching here removes sam.homebase.test and alex.homebase.test.').first()).toBeVisible();
  await expect(dialog.getByRole('list', { name: 'People with access' })).toHaveCount(0);
});

test('public and posted: the link, its preview, and the post on the feed', async ({ app }) => {
  test.setTimeout(90_000);
  await assertTestOrigin(app);
  await serveSecurityContext(app, PEOPLE_KEYS, [BlogConfig.PublicChannelDrive]);
  await app.setViewportSize(DESKTOP);
  // A shared folder makes its notes public without a backend
  const stamp = Date.now();
  const folder = `Lanes shared ${stamp}`;
  await createFolder(app, folder);
  await selectFolder(app, folder);
  const title = `Lanes public ${stamp}`;
  await createNote(app, { title, body: 'For anyone with the link, and for my followers.' });
  await foldersNav(app).getByRole('button', { name: folder, exact: true }).click({ button: 'right' });
  await app.getByRole('menuitem', { name: 'Share folder…' }).click();
  await app.getByRole('dialog', { name: 'Share Folder' }).getByRole('button', { name: 'Share folder', exact: true }).click();
  await expect(app.getByText('Folder shared. 1 note made public.')).toBeVisible();
  await app.keyboard.press('Escape');

  const { docId } = (await app.evaluate(() => window.__journalE2E!.openNoteJSON()))!;
  await app.evaluate((id) => window.__journalE2E!.seedFeedPost(id, 'lanes-post-id', 'A summary for my followers.'), docId);
  await openShareDialog(app, title);
  const dialog = shareDialog(app);
  await expect(accessOption(app, 'Anyone with the link')).toBeChecked();
  await expect(dialog.getByRole('textbox', { name: 'Public link' })).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Link preview' })).toBeVisible();
  const feed = dialog.getByRole('region', { name: 'On your feed' });
  await expect(feed).toBeVisible();
  await expect(feed.getByLabel('Summary', { exact: true })).toHaveValue('A summary for my followers.');
  // Settled: feed access is known, so Update on feed is on. The post itself can't load without a
  // backend, so it can't say Up to date here (unit-tested in publishToFeed.test.ts).
  await expect(dialog.getByRole('button', { name: 'Update on feed' })).toBeEnabled();
  await shoot(app, 'public-posted');
});

test('private and posted: the feed lane stays in proportion with who can open the note (#1603)', async ({ app }) => {
  await assertTestOrigin(app);
  await serveSecurityContext(app, PEOPLE_KEYS, [BlogConfig.PublicChannelDrive]);
  await app.setViewportSize(DESKTOP);
  const title = `Lanes private posted ${Date.now()}`;
  await createNote(app, { title, body: 'Only for me, and a copy for my followers.' });
  const { docId } = (await app.evaluate(() => window.__journalE2E!.openNoteJSON()))!;
  await app.evaluate((id) => window.__journalE2E!.seedFeedPost(id, 'lanes-private-post-id', 'A summary for my followers.'), docId);
  await openShareDialog(app, title);
  const dialog = shareDialog(app);
  await expect(accessOption(app, 'Only you')).toBeChecked();
  const feed = dialog.getByRole('region', { name: 'On your feed' });
  await expect(feed).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Update on feed' })).toBeEnabled();
  // The title shows once in the post card
  await expect(feed.getByText(title, { exact: true })).toHaveCount(1);
  const cover = feed.locator('img.object-cover');
  if (await cover.count()) expect((await cover.boundingBox())!.height).toBeLessThanOrEqual(141);

  // The feed lane is no taller than who can open the note plus the button row
  const who = (await dialog.getByRole('region', { name: 'Who can open the note' }).boundingBox())!;
  const right = (await feed.boundingBox())!;
  const buttonRow = (await dialog.getByRole('button', { name: 'Update on feed' }).boundingBox())!;
  expect(right.height).toBeLessThanOrEqual(who.height + buttonRow.height + 14);
  await shoot(app, 'private-posted');
});

test('posted: why Update on feed is off reads in full beside the icon buttons at a narrow desktop width (#1615)', async ({ app }) => {
  await assertTestOrigin(app);
  await app.setViewportSize({ width: 800, height: 800 });
  const title = `Lanes reason ${Date.now()}`;
  await createNote(app, { title, body: 'Posted, and feed access is not known.' });
  const { docId } = (await app.evaluate(() => window.__journalE2E!.openNoteJSON()))!;
  await app.evaluate((id) => window.__journalE2E!.seedFeedPost(id, 'lanes-reason-post-id', 'A summary.'), docId);
  await openShareDialog(app, title);
  const dialog = shareDialog(app);
  const reason = dialog.getByText(/Checking feed access…|Can't reach your Homebase/);
  await expect(reason).toBeVisible();
  const text = (await reason.innerText()).trim();
  const box = (await reason.boundingBox())!;
  expect(box.height, `"${text}" wraps`).toBeLessThan(40);
  for (const name of ['Copy post link', 'More feed actions']) {
    const icon = (await dialog.getByRole('button', { name }).boundingBox())!;
    const apart = box.x + box.width <= icon.x || icon.x + icon.width <= box.x || box.y + box.height <= icon.y || icon.y + icon.height <= box.y;
    expect(apart, `"${text}" overlaps ${name}`).toBe(true);
  }
  await app.screenshot({ path: test.info().outputPath('feed-reason-800.png') });
});

test('limits: a private note\'s readable copy, the grant for people and the feed\'s first-post permission', async ({ app }) => {
  await assertTestOrigin(app);
  await app.setViewportSize(DESKTOP);
  // Journal's base grants, but not the ones for sharing with people (ReadCircleMembers, transit write) or the feed
  await serveSecurityContext(app, [10, 305, 405]);
  // Private notes on: a new note is created on the encrypted drive
  await app.evaluate((identity) => {
    localStorage.setItem('e2e-zk-private-notes', '1');
    localStorage.setItem(`journal-zk-opt-in:${identity}`, '1');
  }, IDENTITY);
  await app.reload();
  await assertTestOrigin(app);
  await waitForAppReady(app);

  const title = `Lanes limits ${Date.now()}`;
  await createNote(app, { title, body: 'Encrypted on my Homebase.' });
  await openShareDialog(app, title);
  const dialog = shareDialog(app);
  await expect(accessOption(app, 'People you choose')).toBeDisabled();
  await expect(dialog.getByRole('link', { name: /Grant Permissions/ })).toBeVisible();
  await expect(dialog.getByText('The first post asks Homebase for permission to write to your public posts.')).toBeVisible();
  await accessOption(app, 'Anyone with the link').check();
  await expect(dialog.getByText('This is a private note, encrypted on your Homebase.', { exact: false })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Make Note Public' })).toBeVisible();
  await expect(dialog.getByRole('textbox', { name: 'Public link' })).toHaveCount(0);
  await shoot(app, 'limits');
});

import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { createFolder, createNote, foldersNav, screenshotInBothThemes, selectFolder } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';

// #682, #1593: one Share dialog per note: who can open it (only you, people and circles with a
// role, or anyone with the link), and your feed. Backend-free, so this covers the menu, the
// dialog's states and what turning the link on and off does without a Homebase (the
// drive call fails and the note stays as it was). A shared folder makes a note public
// locally, which shows the public state. Sharing with people is covered by the live
// specs next to this one.

const DESKTOP = { width: 1280, height: 800 };
const PHONE = { width: 390, height: 844 };

/** Screenshots the open dialog at 1280 and, as a sheet, at 390, in both themes. */
async function shootBothWidths(page: Page, state: string) {
  await screenshotInBothThemes(page, (theme) => `share-dialog-${state}-${theme}-1280.png`);
  await page.setViewportSize(PHONE);
  await expect(page.getByRole('dialog', { name: 'Share Note' })).toBeVisible();
  await screenshotInBothThemes(page, (theme) => `share-dialog-${state}-${theme}-390.png`);
  await page.setViewportSize(DESKTOP);
}

async function openNoteMenu(page: Page, title: string) {
  await page.getByTestId('note-row').filter({ hasText: title }).click({ button: 'right' });
}

test('one Share… item opens the Share dialog, and the public link turns on and off from it', async ({ app }) => {
  test.setTimeout(90_000);
  await assertTestOrigin(app);
  await app.setViewportSize(DESKTOP);
  const stamp = Date.now();
  const title = `Share dialog ${stamp}`;
  await createNote(app, { title, body: 'A note to share.' });

  // 1. The note menu has one Share… item, and nothing about collaboration.
  await openNoteMenu(app, title);
  const menu = app.getByRole('menu');
  await expect(menu.getByRole('menuitem', { name: 'Share…', exact: true })).toBeVisible();
  await expect(menu.getByRole('menuitem', { name: /Collaborat|Edit Sharing/ })).toHaveCount(0);
  await expect(menu.getByRole('menuitem', { name: /^Share/ })).toHaveCount(1);
  await menu.getByRole('menuitem', { name: 'Share…' }).click();

  // 2. The dialog: who can open the note (only you), and your feed.
  const dialog = app.getByRole('dialog', { name: 'Share Note' });
  const option = (name: 'Only you' | 'People you choose' | 'Anyone with the link') => dialog.getByRole('radio', { name, exact: true });
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('heading', { name: 'Who can open the note' })).toBeVisible();
  await expect(option('Only you')).toBeChecked();
  await expect(dialog.getByRole('heading', { name: 'Your feed' })).toBeVisible();
  // Not shared yet: nothing to stop
  await expect(dialog.getByRole('button', { name: 'Stop sharing', exact: true })).toHaveCount(0);
  const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await shootBothWidths(app, 'restricted');

  // People you choose opens the picker: the owner first.
  await option('People you choose').check();
  await expect(dialog.getByRole('list', { name: 'People with access' })).toContainText('Owner');

  // 3. Turning the link on runs the publish; without a backend it fails, and says so.
  await option('Anyone with the link').check();
  await expect(dialog.getByRole('textbox', { name: 'Public link' })).toHaveCount(0);
  await dialog.getByRole('button', { name: 'Make Note Public' }).click();
  await expect(app.getByText('Failed to make note public')).toBeVisible({ timeout: 30_000 });
  await expect(dialog.getByText('Only you can open')).toBeVisible();
  await dialog.getByRole('button', { name: 'Done' }).click();
  await expect(dialog).toBeHidden();

  // 4. A note in a shared folder is public: the dialog shows the link, and says why
  // it can't also be shared with people.
  const folder = `Shared ${stamp}`;
  await createFolder(app, folder);
  await selectFolder(app, folder);
  const publicTitle = `Public note ${stamp}`;
  await createNote(app, { title: publicTitle, body: 'Hello' });
  await foldersNav(app).getByRole('button', { name: folder, exact: true }).click({ button: 'right' });
  await app.getByRole('menuitem', { name: 'Share folder…' }).click();
  await app.getByRole('dialog', { name: 'Share Folder' }).getByRole('button', { name: 'Share folder', exact: true }).click();
  await expect(app.getByText('Folder shared. 1 note made public.')).toBeVisible();
  await app.keyboard.press('Escape');

  await openNoteMenu(app, publicTitle);
  await app.getByRole('menuitem', { name: 'Share…' }).click();
  await expect(option('Anyone with the link')).toBeChecked();
  await expect(dialog.getByText('Anyone with the link can view', { exact: false }).first()).toBeVisible();
  await expect(dialog.locator('input[readonly]')).toHaveCount(1);
  await expect(dialog.getByText('This note is in a shared folder, so it is public.')).toBeVisible();
  await expect(option('People you choose')).toBeDisabled();
  await expect(dialog.getByLabel('Add people or circles')).toHaveCount(0);
  await shootBothWidths(app, 'public');

  // 5. Turning the link off runs the unpublish; without a backend it fails, and the link stays.
  await option('Only you').check();
  await expect(dialog.getByText('Switching here turns off the public link.')).toBeVisible();
  await dialog.getByRole('button', { name: 'Stop sharing', exact: true }).click();
  await expect(app.getByText('Failed to stop sharing')).toBeVisible({ timeout: 30_000 });
  await expect(dialog.locator('input[readonly]')).toHaveCount(0);
  await expect(dialog.getByText('Anyone with the link can view', { exact: false }).first()).toBeVisible();
  await app.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

// #1416, #1593: once the note is on the feed, the feed area says so, with the post's summary, Update
// on feed, the post's link and Remove from feed.
test('on the feed, the feed area shows the post, its link and Remove from feed', async ({ app }) => {
  test.setTimeout(90_000);
  await assertTestOrigin(app);
  await app.setViewportSize(DESKTOP);
  const title = `Feed preview ${Date.now()}`;
  await createNote(app, { title, body: 'A note on the feed.' });

  // Seed the feed post before the dialog opens, so the preview reads it on first render
  const { docId } = (await app.evaluate(() => window.__journalE2E!.openNoteJSON()))!;
  await app.evaluate((id) => window.__journalE2E!.seedFeedPost(id, 'abc-post-id', 'A summary for the feed card.'), docId);
  await openNoteMenu(app, title);
  await app.getByRole('menuitem', { name: 'Share…' }).click();
  const dialog = app.getByRole('dialog', { name: 'Share Note' });

  const feed = dialog.getByRole('region', { name: 'On your feed' });
  await expect(feed).toBeVisible();
  await expect(dialog.getByText('A copy is on your feed.')).toBeVisible();
  await expect(feed.getByLabel('Summary', { exact: true })).toHaveValue('A summary for the feed card.');
  await expect(feed.getByRole('button', { name: 'Update on feed' })).toBeVisible();
  await expect(feed.getByRole('button', { name: 'Copy post link' })).toBeVisible();
  await feed.getByRole('button', { name: 'More feed actions' }).click();
  await expect(app.getByRole('menuitem', { name: 'Open post' })).toBeVisible();
  await expect(app.getByRole('menuitem', { name: 'Remove from feed' })).toBeVisible();
  await app.keyboard.press('Escape');
  await expect(app.getByRole('menuitem', { name: 'Remove from feed' })).toHaveCount(0);
  await shootBothWidths(app, 'feed-preview');
});

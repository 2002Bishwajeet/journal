import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { createFolder, createNote, foldersNav, screenshotInBothThemes, selectFolder } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';
import { publicLinkSwitch, shareTab } from '../support/shareDialog';

// #682: one Share dialog per note, like Google Docs: people and circles with a role, and
// the public link in its own tab (#1591). Backend-free, so this covers the menu, the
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

  // 2. The dialog opens on People: the owner first. The public link is off, with no link or preview.
  const dialog = app.getByRole('dialog', { name: 'Share Note' });
  await expect(dialog).toBeVisible();
  await expect(shareTab(dialog, 'People')).toHaveAttribute('aria-selected', 'true');
  await expect(dialog.getByRole('heading', { name: 'People with access' })).toBeVisible();
  await expect(dialog.getByRole('list', { name: 'People with access' })).toContainText('Owner');
  await shareTab(dialog, 'Public link').click();
  await expect(shareTab(dialog, 'Public link')).toHaveAccessibleName('Public link · Off');
  await expect(publicLinkSwitch(dialog)).not.toBeChecked();
  await expect(dialog.getByRole('textbox', { name: 'Public link' })).toHaveCount(0);
  await expect(dialog.getByRole('region', { name: 'Link preview' })).toHaveCount(0);
  // Not shared yet: nothing to stop
  await expect(dialog.getByRole('button', { name: 'Stop sharing', exact: true })).toHaveCount(0);
  const overflow = await dialog.evaluate((el) => el.scrollWidth - el.clientWidth);
  expect(overflow).toBeLessThanOrEqual(0);
  await shootBothWidths(app, 'restricted');

  // 3. Turning the link on runs the publish; without a backend it fails, and says so.
  await publicLinkSwitch(dialog).click();
  await expect(app.getByText('Failed to make note public')).toBeVisible({ timeout: 30_000 });
  await expect(publicLinkSwitch(dialog)).not.toBeChecked();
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
  // A public note opens on its link
  await expect(shareTab(dialog, 'Public link')).toHaveAttribute('aria-selected', 'true');
  await expect(shareTab(dialog, 'Public link')).toHaveAccessibleName('Public link · On');
  await expect(publicLinkSwitch(dialog)).toBeChecked();
  await expect(dialog.getByRole('textbox', { name: 'Public link' })).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Link preview' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Open in New Tab' })).toBeVisible();
  await shootBothWidths(app, 'public');
  await shareTab(dialog, 'People').click();
  await expect(dialog.getByText('This note is in a shared folder, so it is public.')).toBeVisible();
  await expect(dialog.getByLabel('Add people or circles')).toHaveCount(0);

  // 5. Turning the link off runs the unpublish; without a backend it fails, and the link stays.
  await shareTab(dialog, 'Public link').click();
  await publicLinkSwitch(dialog).click();
  await expect(app.getByText('Failed to stop sharing')).toBeVisible({ timeout: 30_000 });
  await expect(publicLinkSwitch(dialog)).toBeChecked();
  await app.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
});

// #1416: once the note is on the feed, the Link preview is the feed post's card, with its link.
test('on the feed, the Link preview shows the identity domain and the post link', async ({ app }) => {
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

  const link = dialog.getByLabel('Feed post link', { exact: true });
  await expect(link).toBeVisible();
  const url = await link.inputValue();
  expect(url).toMatch(/^https:\/\/[^/]+\/posts\/public-posts\/abc-post-id$/);
  const preview = dialog.getByRole('region', { name: 'Link preview' });
  await expect(preview.getByText(new URL(url).host, { exact: true }).first()).toBeVisible();
  await expect(preview.getByText('A summary for the feed card.')).toBeVisible();
  await expect(dialog.getByRole('link', { name: 'Open feed post' })).toHaveAttribute('href', url);
  await shootBothWidths(app, 'feed-preview');
});

import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { createNote, inBothThemes, selectFolder } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';

// #443, #1593: Share is a roomy surface. A wide dialog on desktop with who can open the note
// beside your feed, a bottom sheet on phones with the two one under the other, and Export
// lives in the note menu instead. Hermetic, so this is the private state.

const DESKTOP = { width: 1280, height: 720 } as const;
const MOBILE = { width: 390, height: 844 } as const;
const SCREENSHOT_DIR = 'test-results/share-dialog-screenshots';

/** Right-clicks a note in the list, which opens its context menu. */
async function openNoteMenu(page: Page, title: string): Promise<void> {
  await page.getByRole('button').filter({ hasText: title }).first().click({ button: 'right' });
}

async function shoot(page: Page, name: string): Promise<void> {
  await page.screenshot({ path: `${SCREENSHOT_DIR}/${name}.png` });
  await page.screenshot({ path: test.info().outputPath(`${name}.png`) });
}

test('desktop: a wide dialog with your feed beside who can open the note', async ({ app }) => {
  await assertTestOrigin(app);
  await app.setViewportSize(DESKTOP);
  const title = `Share layout ${Date.now()}`;
  await createNote(app, { title, body: 'A note to share.' });

  await openNoteMenu(app, title);
  await expect(app.getByRole('menuitem', { name: 'Export to Markdown' })).toBeVisible();
  await app.getByRole('menuitem', { name: 'Share' }).click();

  const dialog = app.getByRole('dialog');
  await expect(dialog).toBeVisible();
  const who = dialog.getByRole('heading', { name: 'Who can open the note' });
  const feed = dialog.getByRole('heading', { name: 'Your feed' });
  await expect(who).toBeVisible();
  await expect(feed).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Publish to feed' })).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Export to Markdown' })).toHaveCount(0);

  const box = (await dialog.boundingBox())!;
  expect(box.width).toBeGreaterThanOrEqual(860);
  expect(box.height).toBeLessThanOrEqual(DESKTOP.height);

  // The feed sits to the right of who can open the note, both on the first screen
  const whoBox = (await who.boundingBox())!;
  const feedBox = (await feed.boundingBox())!;
  expect(feedBox.x).toBeGreaterThan(whoBox.x + whoBox.width);
  expect(Math.abs(feedBox.y - whoBox.y)).toBeLessThan(4);

  await inBothThemes(app, (theme) => shoot(app, `private-${theme}-1280`));
});

test('mobile: a bottom sheet in one column, with Publish next to Done', async ({ app }) => {
  await assertTestOrigin(app);
  await app.setViewportSize(DESKTOP);
  const title = `Share sheet ${Date.now()}`;
  await createNote(app, { title, body: 'A note to share.' });
  await app.setViewportSize(MOBILE);
  // A phone opens the note full screen; go back to reach its menu. Back pops to
  // where the note was opened (the root, so the sidebar here, #822), so open the folder.
  await app.getByRole('button', { name: /^Back to (?!Journal$)/ }).click();
  await selectFolder(app, 'Main');

  await openNoteMenu(app, title);
  await app.getByRole('menuitem', { name: 'Share' }).click();

  const dialog = app.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Export to Markdown' })).toHaveCount(0);

  // The sheet slides up; measure only once the open animation has finished.
  await dialog.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));

  const box = (await dialog.boundingBox())!;
  expect(box.width).toBeCloseTo(MOBILE.width, 0);
  expect(box.y + box.height).toBeCloseTo(MOBILE.height, 0);
  const overflow = await dialog.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);

  // One column: your feed under who can open the note, Publish in the footer beside Done, 44px tall.
  const who = (await dialog.getByRole('heading', { name: 'Who can open the note' }).boundingBox())!;
  const feed = (await dialog.getByRole('heading', { name: 'Your feed' }).boundingBox())!;
  expect(feed.y).toBeGreaterThan(who.y);
  const done = (await dialog.getByRole('button', { name: 'Done' }).boundingBox())!;
  const publish = (await dialog.getByRole('button', { name: 'Publish to feed' }).boundingBox())!;
  expect(Math.abs(publish.y - done.y)).toBeLessThan(2);
  expect(publish.height).toBeGreaterThanOrEqual(44);
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible();

  await inBothThemes(app, (theme) => shoot(app, `private-${theme}-390`));
});

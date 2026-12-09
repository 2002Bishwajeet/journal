import type { Locator, Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { createNote, inBothThemes, selectFolder } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';
import { shareTab } from '../support/shareDialog';

// #443, #1591: Share is a dialog on desktop and a full-screen sheet on phones, in three tabs:
// People, Public link and Feed. Export lives in the note menu instead. Hermetic, so this is
// a private note; the public state is in share-dialog.spec.ts and the live tier.

const DESKTOP = { width: 1280, height: 720 } as const;
const MOBILE = { width: 390, height: 844 } as const;
const TABS = ['People', 'Public link', 'Feed'] as const;

/** Right-clicks a note in the list, which opens its context menu. */
async function openNoteMenu(page: Page, title: string): Promise<void> {
  await page.getByRole('button').filter({ hasText: title }).first().click({ button: 'right' });
}

/**
 * Opens each tab in turn: the tabs fit without scrolling sideways, as does the open panel,
 * and the dialog keeps its size. Screenshots each tab in both themes.
 */
async function checkTabs(page: Page, dialog: Locator, width: number): Promise<void> {
  const tabList = dialog.getByRole('tablist', { name: 'Sharing options' });
  const fits = (el: Element) => el.scrollWidth <= el.clientWidth;
  expect(await tabList.evaluate(fits)).toBe(true);
  const size = (await dialog.boundingBox())!;
  for (const name of TABS) {
    const tab = shareTab(dialog, name);
    await tab.click();
    await expect(tab).toHaveAttribute('aria-selected', 'true');
    const panel = dialog.getByRole('tabpanel');
    await expect(panel).toBeVisible();
    // The panel's scroll area: nothing in it is wider than the dialog
    expect(await panel.evaluate((el) => el.parentElement!.scrollWidth <= el.parentElement!.clientWidth)).toBe(true);
    expect((await dialog.boundingBox())!.height).toBeCloseTo(size.height, 0);
    const slug = name.toLowerCase().replace(' ', '-');
    await inBothThemes(page, (theme) => page.screenshot({ path: test.info().outputPath(`share-${slug}-${theme}-${width}.png`) }));
  }
}

test('desktop: a dialog in three tabs, opening on People for a private note', async ({ app }) => {
  await assertTestOrigin(app);
  await app.setViewportSize(DESKTOP);
  const title = `Share layout ${Date.now()}`;
  await createNote(app, { title, body: 'A note to share.' });

  await openNoteMenu(app, title);
  await expect(app.getByRole('menuitem', { name: 'Export to Markdown' })).toBeVisible();
  await app.getByRole('menuitem', { name: 'Share' }).click();

  const dialog = app.getByRole('dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Export to Markdown' })).toHaveCount(0);
  await expect(dialog.getByRole('tab')).toHaveText(['People (1)', 'Public link · Off', 'Feed']);
  await expect(shareTab(dialog, 'People')).toHaveAttribute('aria-selected', 'true');

  const box = (await dialog.boundingBox())!;
  expect(box.width).toBeLessThanOrEqual(600);
  expect(box.height).toBeLessThanOrEqual(DESKTOP.height);

  // Private: the Public link tab has the switch and no link or preview; Feed has its preview.
  await checkTabs(app, dialog, DESKTOP.width);
  await shareTab(dialog, 'Public link').click();
  await expect(dialog.getByRole('switch', { name: 'Public link', exact: true })).not.toBeChecked();
  await expect(dialog.getByRole('textbox', { name: 'Public link' })).toHaveCount(0);
  await expect(dialog.getByRole('region', { name: 'Link preview' })).toHaveCount(0);
  await shareTab(dialog, 'Feed').click();
  await expect(dialog.getByRole('button', { name: 'Publish to feed' })).toBeVisible();
  await expect(dialog.getByRole('region', { name: 'Link preview' })).toBeVisible();
});

test('mobile: a full-screen sheet with the same tabs, 44px tall', async ({ app }) => {
  await assertTestOrigin(app);
  await app.setViewportSize(DESKTOP);
  const title = `Share sheet ${Date.now()}`;
  await createNote(app, { title, body: 'A note to share.' });
  await app.setViewportSize(MOBILE);
  // A phone opens the note full screen; go back to reach its menu. Back pops to
  // where the note was opened (the root, so the sidebar here, #822), so open the folder.
  await app.getByRole('button', { name: /^Back to (?!notes$)/ }).click();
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
  expect(box.height).toBeCloseTo(MOBILE.height, 0);
  const overflow = await dialog.evaluate((el) => ({ scroll: el.scrollWidth, client: el.clientWidth }));
  expect(overflow.scroll).toBeLessThanOrEqual(overflow.client);
  await expect(dialog.getByRole('button', { name: 'Close' })).toBeVisible();

  // The tabs share the width, each a full tap target
  for (const name of TABS) expect((await shareTab(dialog, name).boundingBox())!.height).toBeGreaterThanOrEqual(44);
  await checkTabs(app, dialog, MOBILE.width);
});

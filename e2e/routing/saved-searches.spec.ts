import type { Page } from '@playwright/test';
import { test, expect, waitForAppReady } from '../fixtures';
import { assertTestOrigin } from '../support/origin-guard';
import { screenshotInBothThemes } from '../support/actions';
import { withMobilePage } from '../support/mobile';

// A search saved in the search dialog survives a reload and opens from the sidebar (#1646).

const QUERY = 'tag:work after:month';
const section = (page: Page) => page.getByRole('navigation', { name: 'Saved searches' });
const dialogOf = (page: Page) => page.getByRole('dialog', { name: 'Search notes' });

/** Saves QUERY from the open dialog. `size` names the screenshots. */
async function saveSearch(page: Page, size: string) {
  const dialog = dialogOf(page);
  await dialog.getByPlaceholder('Search notes...').fill(QUERY);
  await expect(dialog.locator('[id^="search-result-"]').filter({ hasText: 'Body of' })).toHaveCount(2);
  await dialog.getByRole('button', { name: 'Save search' }).click();
  await expect(dialog.getByRole('button', { name: 'Saved', exact: true })).toBeVisible();
  await screenshotInBothThemes(page, (theme) => `save-search-${theme}-${size}.png`);
}

async function reload(page: Page) {
  await page.evaluate(() => window.__journalE2E!.syncToDisk());
  await page.reload();
  await waitForAppReady(page);
}

/** Travel 3 and Work 3 have the tag "work". */
async function seed(page: Page) {
  await assertTestOrigin(page);
  await page.evaluate(() => window.__journalE2E!.seedFolders([{ name: 'Travel', count: 3 }, { name: 'Work', count: 3 }]));
}

test('a saved search opens from the sidebar after a reload, on a desktop', async ({ app }) => {
  await seed(app);
  await app.keyboard.press('ControlOrMeta+k');
  await saveSearch(app, 'desktop');
  await app.keyboard.press('Escape');
  await expect(dialogOf(app)).toBeHidden();
  await reload(app);

  await section(app).getByRole('button', { name: QUERY, exact: true }).click();
  const list = app.locator('[data-pane="note-list"]');
  await expect(list.getByText(QUERY, { exact: true })).toBeVisible();
  const rows = list.getByTestId('note-row');
  await expect(rows).toHaveCount(2);
  await screenshotInBothThemes(app, (theme) => `saved-search-${theme}-desktop.png`);

  // Opening a note keeps the list.
  await rows.filter({ hasText: 'Travel 3' }).click();
  await expect(app).toHaveURL(/[?&]search=/);
  await expect(rows).toHaveCount(2);
});

test('a saved search opens from the sidebar after a reload, on a phone', async ({ browser }) => {
  await withMobilePage(browser, async (page) => {
    await seed(page);
    await page.getByRole('complementary', { name: 'Sidebar' }).getByRole('button', { name: 'Search', exact: true }).click();
    await saveSearch(page, '393x852');
    await dialogOf(page).getByRole('button', { name: 'Cancel' }).click();
    await expect(dialogOf(page)).toBeHidden();
    await reload(page);

    await section(page).getByRole('button', { name: QUERY, exact: true }).click();
    await expect(page.getByRole('heading', { name: QUERY })).toBeVisible();
    await expect(page.locator('[data-pane="note-list"]').getByTestId('note-row')).toHaveCount(2);
    await screenshotInBothThemes(page, (theme) => `saved-search-${theme}-393x852.png`);
  });
});

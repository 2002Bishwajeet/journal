import { devices, type Page } from '@playwright/test';
import { test, expect, waitForAppReady, withFencedPage } from '../fixtures';
import { expectOldNote, NOTE_TITLE, seedOldDatabase } from '../support/oldDatabase';
import { assertTestOrigin } from '../support/origin-guard';

// The first launch after the update to PGlite 0.6 (PostgreSQL 19) on a device whose notes are in a
// PostgreSQL 18 database, which the new engine refuses (#1731). A mobile spec, so that it runs in WebKit too:
// its IndexedDB is the one that differs, and an iPhone has the least memory for the move.

// The seed, both engines' boots and a second launch, on a CI runner.
test.setTimeout(180_000);

const databases = (page: Page) => page.evaluate(async () => (await indexedDB.databases()).map(({ name }) => name));

test('moves the PostgreSQL 18 database at the first launch, and deletes it at the next', async ({ browser }) => {
  const { defaultBrowserType: _engine, ...iphone } = devices['iPhone 15'];
  await withFencedPage(browser, { ...iphone, storageState: 'e2e/fixtures/hermetic-auth.json', serviceWorkers: 'block' }, async (page) => {
    await seedOldDatabase(page.context(), 'pglite-v5');

    await page.goto('/', { waitUntil: 'commit' });
    await expect(page.getByText(/^Updating your notes database… \d+%$/)).toBeVisible({ timeout: 30_000 });
    await assertTestOrigin(page);
    await waitForAppReady(page);
    await expectOldNote(page);
    expect(await databases(page)).toEqual(expect.arrayContaining(['/pglite/journal-db-pg18', '/pglite/journal-db-pg19']));

    // The reload stays in the note's folder, where a phone hides the list of folders.
    await page.reload();
    await waitForAppReady(page);
    await expect(page.getByText(NOTE_TITLE)).toBeVisible({ timeout: 20_000 });
    await expect.poll(() => databases(page), { timeout: 20_000 }).not.toContain('/pglite/journal-db-pg18');
  });
});

import { test, expect, waitForAppReady } from '../fixtures';
import { expectOldNote, seedOldDatabase } from '../support/oldDatabase';
import { assertTestOrigin } from '../support/origin-guard';

// Two tabs booting at once on legacy PGlite 0.4 data: exactly one moves it
// (the Web Lock in openDatabase, #156) and both end up with the notes.

test.use({ storageState: 'e2e/fixtures/hermetic-auth.json' });

// On a CI runner the seed, the dump, the restore and the second tab's boot
// take ~30s before any assertion runs (~10s locally), so the 30s default
// ends the test mid-way. Budget for the whole two-tab move plus a reload.
test.setTimeout(120_000);

const MOVE_LOG = '[DB] Moving the pg17 database to pg19';

test('only one of two tabs opened at once migrates the legacy database', async ({ context }) => {
  await seedOldDatabase(context, 'pglite-v4');

  const a = await context.newPage();
  const b = await context.newPage();
  const logs: string[] = [];
  for (const p of [a, b]) p.on('console', (msg) => logs.push(msg.text()));

  await Promise.all([a.goto('/'), b.goto('/')]);
  await Promise.all([a, b].map((p) => assertTestOrigin(p)));
  await Promise.all([a, b].map((p) => waitForAppReady(p)));

  expect(logs.filter((text) => text.includes(MOVE_LOG))).toHaveLength(1);
  for (const p of [a, b]) await expectOldNote(p);

  await b.reload();
  await assertTestOrigin(b);
  await waitForAppReady(b);
  await expectOldNote(b);
});

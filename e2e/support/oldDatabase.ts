import path from 'node:path';
import type { BrowserContext, Page } from '@playwright/test';
import { expect } from '../fixtures';
import { selectFolder } from './actions';
import { assertTestOrigin } from './origin-guard';

/** The retired engines, by the package alias that has them, and the database each left. */
const DATA_DIRS = { 'pglite-v4': 'idb://journal-db', 'pglite-v5': 'idb://journal-db-pg18' };

/** The version stamp an app build on that engine left. */
const VERSIONS = { 'pglite-v4': '0.4', 'pglite-v5': '0.5' };

export const NOTE_TITLE = 'Note from an older build';

// Served on a static same-origin page, never the app shell, so the app can't
// boot and move the data mid-seed. The origin check guards the real local DB.
const seedHtml = (engine: keyof typeof DATA_DIRS) => `<!doctype html>
<script type="module">
  if (location.origin !== 'http://127.0.0.1:4173') throw new Error('Refusing to seed ' + location.origin);
  const { PGlite } = await import('/__e2e/${engine}/index.js');
  const db = await PGlite.create('${DATA_DIRS[engine]}');
  // No schema_meta; created_at is there because every real old database has had
  // it since the first schema, and the app's queries read it.
  await db.exec(\`
    CREATE TABLE document_updates (id SERIAL PRIMARY KEY, doc_id UUID NOT NULL, update_blob BYTEA NOT NULL, created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP);
    CREATE TABLE search_index (doc_id UUID PRIMARY KEY, title TEXT NOT NULL, plain_text_content TEXT DEFAULT '', metadata JSONB NOT NULL DEFAULT '{}');
    CREATE TABLE folders (id UUID PRIMARY KEY, name TEXT NOT NULL, created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP);
  \`);
  await db.query('INSERT INTO search_index (doc_id, title, metadata) VALUES ($1, $2, $3)', [
    '3f0c2a8e-5b1d-4c7e-9a6f-2d8b4e1c7a90',
    '${NOTE_TITLE}',
    JSON.stringify({
      folderId: '06cf9262-4eae-4276-b0d1-8ca3cf5be6f4',
      archivalStatus: 0,
      timestamps: { created: '2026-01-01T00:00:00.000Z', modified: '2026-01-01T00:00:00.000Z' },
    }),
  ]);
  await db.close();
  localStorage.setItem('journal-pglite-version', '${VERSIONS[engine]}');
  // Production builds silence console.log unless the Homebase debug flag is
  // set (src/lib/utils/initLogging.ts), and the move is observed through it.
  localStorage.setItem('debug', '1');
  window.__seeded = true;
</script>`;

/** Leaves the database of an older app build, with a note in it, written by the real engine in the browser. */
export async function seedOldDatabase(context: BrowserContext, engine: keyof typeof DATA_DIRS): Promise<void> {
  const dist = path.resolve('node_modules', engine, 'dist');
  await context.route(`**/__e2e/${engine}/**`, (route) => {
    const rest = new URL(route.request().url()).pathname.replace(`/__e2e/${engine}/`, '');
    return route.fulfill({ path: path.join(dist, rest) });
  });
  await context.route('**/__e2e/seed.html', (route) => route.fulfill({ contentType: 'text/html', body: seedHtml(engine) }));

  const seed = await context.newPage();
  await seed.goto('/__e2e/seed.html');
  await assertTestOrigin(seed);
  await seed.waitForFunction(() => (window as { __seeded?: boolean }).__seeded === true, null, { timeout: 60_000 });
  await seed.close();
}

/** The app shows the note of seedOldDatabase. */
export async function expectOldNote(page: Page): Promise<void> {
  await expect(page.getByText("Couldn't open your journal")).toHaveCount(0);
  // The note list is per folder; the seeded note lives in Main.
  await selectFolder(page, 'Main');
  // The folder's live query can take a few seconds to settle after a move on CI.
  await expect(page.getByText(NOTE_TITLE)).toBeVisible({ timeout: 20_000 });
}

/**
 * Fails if a retired PGlite engine reached the service worker's precache (#1731), about 17 MB each.
 *
 * vite.config.ts builds their worker and all that only it loads into dist/assets/pglite-v4 and
 * pglite-v5. The first stays out of the list in sw.js; sw.ts keeps the second, which is in the list,
 * apart from the precache. So the rest of the list must have the files of one Postgres, the live one.
 *
 * Run after `npm run build`.
 */
import fs from 'fs';

const ASSETS = 'dist/assets';
const KEPT_APART = 'assets/pglite-v5/';

const listed = [...new Set([...fs.readFileSync('dist/sw.js', 'utf8').matchAll(/"url":"([^"]+)"/g)].map((m) => m[1].replace(/^\//, '')))];
const precached = listed.filter((url) => !url.startsWith(KEPT_APART));
const problems = [];

for (const dir of ['pglite-v4', 'pglite-v5']) {
    if (!fs.readdirSync(`${ASSETS}/${dir}`).some((file) => file.endsWith('.wasm'))) problems.push(`${ASSETS}/${dir} has no engine`);
}
for (const file of [/\/pglite-[^/]+\.wasm$/, /\/pglite-[^/]+\.data$/, /\/initdb-[^/]+\.wasm$/, /\/pg_trgm[^/]+\.gz$/, /\/unaccent[^/]+\.gz$/]) {
    const found = precached.filter((url) => file.test(url));
    if (found.length !== 1) problems.push(`the precache needs one file like ${file}, the live engine's, and has: ${found.join(', ') || 'none'}`);
}
problems.push(...precached.filter((url) => /pglite-v\d|pglite-old-worker|pg_dump/.test(url)).map((url) => `${url} is precached`));
// Offline, a device whose database still has to move needs all of it.
const oldEngine = fs.readdirSync(`${ASSETS}/pglite-v5`).filter((file) => !listed.includes(KEPT_APART + file));
if (oldEngine.length) problems.push(`sw.ts can't cache ${oldEngine.join(', ')} for an offline move`);

if (problems.length) {
    console.error(`::error::The service worker's file list is wrong. See separateOldEngines in vite.config.ts:\n  ${problems.join('\n  ')}`);
    process.exit(1);
}

// Fewer than the build's reported entry count: a few icons are listed twice
// (once via includeAssets/manifest icons, once via the glob) and dedup here.
console.log(`Retired PGlite engines kept out of the precache. ${precached.length} unique precache URLs.`);

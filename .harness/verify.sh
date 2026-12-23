#!/usr/bin/env bash
set -euo pipefail

# Vitest exits 0 when `-t` matches nothing, so each block also needs a passed test in its summary.
t() {
  local out
  out=$(npx vitest run "$@" 2>&1) || { printf '%s\n' "$out"; return 1; }
  printf '%s\n' "$out" | tail -8
  grep -qE 'Tests .*[1-9][0-9]* passed' <<<"$out" || { echo "No tests found: vitest $*"; return 1; }
}

MOVE=src/__tests__/pgliteMove.test.ts

# "A browser with a plain PostgreSQL 18 database, and the native app with an encrypted one, open after the update with
# the same rows in every table, including unsynced changes, note history and app_state. Tests write the old database
# with the real 0.5 engine, never a mock."
t "$MOVE" -t 'same rows in every table'

# "A PostgreSQL 17 database (PGlite 0.3 and 0.4) still moves, straight to 19; the fallback in openWithLegacyEngines
# opens PostgreSQL 18 directories with the 0.5 engine."
t src/__tests__/pgliteLegacyDump.test.ts
t "$MOVE" -t 'PostgreSQL 17'

# "The old engine runs in its own worker, which is terminated before the new engine starts, so the two are never in
# memory together. The PR states the measured peak for a 100 MB database." (the peak is stated in the PR)
t "$MOVE" -t 'never in memory together'

# "The restore is one durable transaction and happens at most once. A crash, a full disk or a closed tab at any step
# leaves the old database intact, and the next launch starts again; tests stop it after the dump, during the restore
# and before the stamp."
t "$MOVE" -t 'stopped'

# "If the move fails, the app opens the old database with the old engine for that launch, so the notes stay readable
# and unsynced changes still sync, and it tries again at the next launch. It never opens an empty database while the
# old one holds data."
t "$MOVE" -t 'when the move fails'

# "The old database is deleted only on a later launch, after the new one has opened and no change was written to the old
# one since the dump. Reset local data and sign-out delete both."
t "$MOVE" -t 'deleting the old database'
t "$MOVE" -t 'reset and sign-out'

# "Two tabs, and a tab still running the old build, do not lose edits: one tab moves the data under a Web Lock, and an
# edit the old build saves meanwhile reaches the new database or is still synced."
t "$MOVE" -t 'other tabs'

# "An encrypted database is never written to disk unencrypted, dump included; a passphrase-protected one asks once."
t "$MOVE" -t 'never unencrypted'
t "$MOVE" -t 'passphrase'

# "The splash shows that the database is being updated. A launch with nothing to move loads no old engine and is not
# slower, and no old engine is in the service worker's precache."
t src/__tests__/splashDatabaseUpdate.test.tsx
t "$MOVE" -t 'nothing to move'
npm run build
node scripts/check-precache.mjs

# "src/lib/db/pgliteWorkerHost.ts is compared with the 0.6.4 worker and its drift guard updated."
t src/__tests__/pgliteWorkerHost.test.ts

# "An e2e boot spec seeds a real PostgreSQL 18 IndexedDB database, starts the new build and finds the notes, in Chromium
# and WebKit." (listed here for both engines; CI runs it)
for project in mobile-chromium mobile-webkit; do
  npx playwright test --project="$project" --list e2e/boot/pg18-move.mobile.spec.ts
done

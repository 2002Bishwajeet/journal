#!/usr/bin/env bash
set -euo pipefail

# Only on a Mac, once the PR is open: "in the `ios-share` job, "leave" logs that `snapshot.json` had the last edit
# less than 3000 ms after the app was left" (gh workflow run ios-safari.yml --ref <branch> -f share_only=true).

# "A pending title save runs at once when the page becomes hidden and on `pagehide`, and once only."
npx vitest run src/__tests__/titleSave.test.tsx -t "saves a pending title"

# "A title typed right before the page is unloaded is there on the next load even if its database write never
# finished, as #873 does for the text."
npx vitest run src/__tests__/unsavedTitles.test.ts -t "restores a title whose write never finished"
# "In the native app the copy is sealed as the text's is, and signing out discards it."
npx vitest run src/__tests__/nativeLocalStores.test.ts -t "seals the unload copy of a title"
npx vitest run src/__tests__/unsavedTitles.test.ts -t "signing out"

# "A restored title never overwrites a newer one from another device or tab."
npx vitest run src/__tests__/unsavedTitles.test.ts -t "newer title"

# "Unit tests in `src/__tests__/` cover the three points above."
npx vitest run src/__tests__/titleSave.test.tsx src/__tests__/unsavedTitles.test.ts src/__tests__/nativeLocalStores.test.ts

# "A Playwright spec types a title, reloads at once and finds the title (CI runs it)." Here: the spec is there.
npx playwright test --project=hermetic --list e2e/editor/persist.spec.ts -g "a title typed just before a reload" | grep "Total: 1 test"

# "its limit in `e2e/ios/bridge-check.ts` is 5 s again"
grep -qE "waitFor\('the last edit in snapshot.json', .*, (5000|5_000)\)" e2e/ios/bridge-check.ts
# The snapshot write that follows the save waits for no timer once the app is left.
npx vitest run src/__tests__/useNativeBridge.test.ts -t "leav"

#!/usr/bin/env bash
# Acceptance contract for #1646.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

# "Saving, renaming, deleting and opening a saved search work. Proved by unit tests of the components and hooks."
npx vitest run src/__tests__/searchModal.test.tsx -t "saved search"
npx vitest run src/__tests__/savedSearchSidebar.test.tsx -t "opens|renames|deletes"
npx vitest run src/__tests__/noteListHooks.test.ts -t "saved search"

# "A filter-only list updates when a note starts to match, and a free-text list doesn't re-query while a note is edited. Proved by unit tests."
npx vitest run src/__tests__/savedSearchList.test.ts -t "starts to match|does not search again"

# "Locked and hidden notes show up in a saved search only where the normal search shows them. Proved by a unit test."
npx vitest run src/__tests__/savedSearchList.test.ts -t "locked"

# "An e2e spec saves a search, reloads and opens it from the sidebar, at desktop and at phone width, with screenshots. CI runs it."
# No browser here: CI's e2e job runs the spec.
list="$(npx playwright test --list --project=hermetic e2e/routing/saved-searches.spec.ts)"
grep -q "desktop" <<<"$list"
grep -q "phone" <<<"$list"
grep -q "reload" e2e/routing/saved-searches.spec.ts
grep -q "screenshotInBothThemes" e2e/routing/saved-searches.spec.ts

# "The section can be used with the keyboard and has accessible names. Proved by unit tests."
npx vitest run src/__tests__/savedSearchSidebar.test.tsx -t "keyboard|accessible name"

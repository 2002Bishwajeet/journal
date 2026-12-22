#!/usr/bin/env bash
# Acceptance contract for #1645
set -euo pipefail

run() { npx vitest run src/__tests__/savedSearches.test.ts -t "$1"; }

# "Create, rename, change the query and delete work offline and reach a second client after a sync.
#  Proved by unit tests with a fake drive."
run 'reach a second client'

# "Two devices that each add a search end up with both; two that change the same one keep the newer
#  change; a deleted one stays deleted. Proved by unit tests."
run 'two devices'

# "Notes sync ignores the new file type. Proved by a unit test."
run 'notes sync ignores'

# "AGENTS.md lists the new file and data type."
grep -F '| Saved search file / data type (#1645) | `611` / `713` |' AGENTS.md
npx vitest run src/__tests__/savedSearches.test.ts -t 'file type 611 and data type 713'

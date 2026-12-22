#!/usr/bin/env bash
set -euo pipefail

# "src/components/modals/SearchModal.tsx: a second press while a save is in flight, or before the
# saved list updates, does not insert another row with the same query"
npx vitest run src/__tests__/searchModal.test.tsx -t '#1667'

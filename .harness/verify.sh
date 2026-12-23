#!/usr/bin/env bash
# Acceptance contract for #1701. CI runs the adapted e2e specs.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
t() { npx vitest run src/__tests__/searchModal.test.tsx -t "$1"; }

# On a phone the search uses the page background, no result looks selected until one is pressed, and results have no
# match-type badge.
t 'on a phone, uses the page background'
t 'on a phone, no result looks selected'
t 'on a phone, results have no match-type badge'

# The empty state on a phone says what search looks through, without tag: syntax.
t 'on a phone, the empty state'

# Closing search on a phone animates out with the motion tokens the sheets use, faster than it opens, and at once with
# reduced motion.
t 'closing on a phone fades out'
t 'closing with reduced motion'
npx vitest run src/__tests__/motion.test.ts

# Arrow keys, Enter and the selected row still work on desktop; unit tests cover both layouts.
t 'on a desktop'
npx vitest run src/__tests__/useSearchModal.recent.test.tsx -t 'arrow keys'

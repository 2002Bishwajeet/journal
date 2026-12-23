#!/usr/bin/env bash
# Acceptance contract for #1702. The mobile Playwright specs (settings/drill-in, routing/motion) run in CI's e2e job.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"

# - [ ] On a phone, opening a Settings page slides it in full width with the push motion tokens,
#       and Back plays the reverse; with reduced motion both are instant.
npx vitest run src/__tests__/mobileSettings.test.tsx -t 'Settings slide'
npx vitest run src/__tests__/navDirection.test.ts src/__tests__/motion.test.ts

# - [ ] The note list header uses the same Back button as the note header: same icon size,
#       position, touch target and a label with where it goes.
npx vitest run src/__tests__/phoneBack.test.tsx -t 'same Back button'

# - [ ] Edge swipe and the Android back button still work in both places.
npx vitest run src/__tests__/phoneBack.test.tsx -t 'system Back'
npx vitest run src/__tests__/edgeSwipe.test.ts src/__tests__/useOverlayHistory.test.ts src/__tests__/useBackTo.test.ts

# - [ ] Unit or e2e tests cover the Settings Back path and the list Back label.
npx vitest run src/__tests__/mobileSettings.test.tsx -t 'back button'
npx vitest run src/__tests__/phoneBack.test.tsx -t 'names where it goes'

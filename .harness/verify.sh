#!/usr/bin/env bash
set -euo pipefail

# "Tapping New note on a phone opens the keyboard with the caret in the empty title, in the iOS app and in Mobile Safari."
npx vitest run src/__tests__/newNoteTitleFocus.test.tsx -t 'hands the keyboard over to the title'
npx vitest run src/__tests__/noteListHooks.test.ts -t 'focuses a field inside the New note tap'

# "If the note can't be made, or the user goes back before it loads, the keyboard closes and no hidden field keeps the focus."
npx vitest run src/__tests__/noteListHooks.test.ts -t "closes the keyboard when the note can't be made"
npx vitest run src/__tests__/noteListHooks.test.ts -t 'closes the keyboard when the user goes back before the note loads'

# "The helper field is never visible, is not read by VoiceOver, does not scroll or zoom the page, and text typed before the title is ready is not lost."
npx vitest run src/__tests__/newNoteTitleFocus.test.tsx -t 'the helper field is hidden, off VoiceOver and too large to zoom'
npx vitest run src/__tests__/newNoteTitleFocus.test.tsx -t 'keeps and saves text typed before the title is ready'

# "Desktop behaves as before."
npx vitest run src/__tests__/noteListHooks.test.ts -t 'adds no helper field on desktop'
npx vitest run src/__tests__/newNoteTitleFocus.test.tsx -t 'does not focus on desktop'

# "A step of the iOS simulator check (e2e/ios) taps New note and fails when the keyboard is not shown; unit tests cover the hand-over and the clean-up."
# The step itself runs on a macOS runner (the ios-check label); its verdict is unit-tested here.
npx vitest run src/__tests__/iosSafariChecks.test.ts -t 'New note'

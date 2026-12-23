#!/usr/bin/env bash
set -euo pipefail

# Only on a Mac: "In the iOS app the page reaches the bottom of the screen" and "With the keyboard open, the editor
# and its toolbar still end at the keyboard" are the `height` and `keyboard` steps of the `ios-share` job
# (gh workflow run ios-safari.yml --ref <branch> -f share_only=true). Below are the rules those steps judge by.

# "In the iOS app the page reaches the bottom of the screen, and the tab bar sits above the home indicator with no second gap."
npx vitest run src/__tests__/iosSafariChecks.test.ts -t "app tab bar"

# "With the keyboard open, the editor and its toolbar still end at the keyboard, and closing it brings the full height back."
npx vitest run src/__tests__/iosSafariChecks.test.ts -t "app toolbar"

# "A step of the ios-share check fails when the page ends above the bottom of the screen."
npx vitest run src/__tests__/iosSafariChecks.test.ts -t "page ends above the bottom of the screen"
grep -q "await step('height'" e2e/ios/share-check.ts
grep -q "await step('keyboard'" e2e/ios/share-check.ts

# "The cause is named in the PR, with the evidence for it." The PR body says it; the fix for it is in the web view's setup.
grep -q "setContentInsetAdjustmentBehavior" src-tauri/src/lib.rs

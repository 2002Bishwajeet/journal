#!/usr/bin/env bash
set -euo pipefail

# "The link sheet's URL field is visible above the keyboard every time it takes focus in Mobile Safari."
# The sheet's place depends only on its --sheet-bottom, so each viewport state Safari passes through is
# a unit test here. The real thing runs on a macOS runner (ios-safari.yml, step link-sheet-keyboard).
npx vitest run src/__tests__/sheet.test.tsx -t 'sits on the keyboard when innerHeight grows back with no event'
npx vitest run src/__tests__/sheet.test.tsx -t 'sits on the keyboard once the window reports the new innerHeight'
npx vitest run src/__tests__/sheet.test.tsx -t 'fits the sheet above the keyboard when Safari shrinks innerHeight'
npx vitest run src/__tests__/sheet.test.tsx -t 'sits on the keyboard in the iOS app'

#!/usr/bin/env bash
set -euo pipefail

# "The link sheet's URL field is visible above the keyboard every time it takes focus in Mobile Safari."
npx vitest run src/__tests__/sheet.test.tsx -t 'window reports the new innerHeight'

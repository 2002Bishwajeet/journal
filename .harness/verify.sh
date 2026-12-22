#!/usr/bin/env bash
set -euo pipefail

# "The check goes past the welcome screen to the sign-in field."
npx vitest run src/__tests__/firstRun.test.ts
awk '/\/welcome`\)/{w=1} w && /tap\(.button=I have an identity.\)/{b=1} b && /tap\(.#identity.\)/{ok=1} END{exit !ok}' e2e/ios/safari-check.ts
npx eslint e2e/ios/safari-check.ts

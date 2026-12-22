#!/usr/bin/env bash
set -euo pipefail

# "The last 10 starts are kept across launches, the oldest go first, and sign-out clears them. Proved by unit tests."
npx vitest run src/__tests__/bootStarts.test.ts -t 'last 10 starts'
npx vitest run src/__tests__/logoutFlush.test.ts -t 'clears the recorded starts'

# "A start that never finishes is listed with the last step it reached. Proved by a unit test."
npx vitest run src/__tests__/bootStarts.test.ts -t 'never finishes'

# "Diagnostics and the copied report show them, with no note title, identity or address in them. Proved by unit tests."
npx vitest run src/__tests__/diagnosticsReport.test.ts -t 'recorded starts'
npx vitest run src/__tests__/recentStarts.test.ts -t 'Diagnostics lists'

# "Recording adds no database write before the app is shown. Proved by a unit test."
npx vitest run src/__tests__/bootStarts.test.ts -t 'no database write'

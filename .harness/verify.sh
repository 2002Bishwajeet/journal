#!/usr/bin/env bash
set -euo pipefail

# "A get_note read without blockIds or section, with includeState, returns blockStates only for live blocks
# present in the returned markdown, in both the markdown and blocks formats."
npx vitest run src/__tests__/mcpReadTools.test.ts src/__tests__/mcpReadLog.test.ts -t "#1628"

# "A deleted block's saved state does not appear in blockStates for a full-note read, and a full read and a
# section read of the same block agree."
npx vitest run src/__tests__/mcpReadTools.test.ts -t "deleted block"

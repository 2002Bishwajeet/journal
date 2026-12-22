#!/usr/bin/env bash
set -euo pipefail

# "A retry reply after the network returns does not show the raw 'Not a valid Homebase identity' text
# from NotAHomebaseError; it uses the same plain explanation as the other path (mcp/firstRun.ts, around line 89)."
npx vitest run src/__tests__/mcpFirstRun.test.ts -t "retry after the network returns"

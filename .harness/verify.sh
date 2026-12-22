#!/usr/bin/env bash
set -euo pipefail

# "get_note takes an optional boolean includeState. With it, the result has blockStates ... a note with no saved state gives an empty object."
npx vitest run src/__tests__/mcpReadTools.test.ts -t "includeState returns the saved state"

# "includeState works with the default markdown format and with format blocks; when blockIds or section narrows the blocks, only the states of the returned blocks come back."
npx vitest run src/__tests__/mcpReadTools.test.ts -t "includeState with format blocks"

# "Without includeState, get_note's result is unchanged, with no blockStates key."
npx vitest run src/__tests__/mcpReadTools.test.ts -t "without includeState"

# "The state is inside the untrusted-note-content envelope with the rest of the result, and a note without a grant is refused as before."
npx vitest run src/__tests__/mcpServer.test.ts -t "keeps saved state inside the envelope"

# "get_note's description and the Saved state section of mcp/AUTHORING.md say how to read state with includeState ..."
npx vitest run src/__tests__/mcpServer.test.ts -t "says how to read saved state"
npx vitest run src/__tests__/mcpToolList.test.ts

#!/usr/bin/env bash
# Acceptance contract for #1656. The last two criteria need the live E2E run (label e2e-live) once the PR
# is open: e2e/sync/zk-drive.live.spec.ts covers them, and CI runs it.
set -euo pipefail

# "On a private-drive note a person can be added as Editor, and changed between Viewer and Editor. On a
# journal-drive note Editor is disabled for people with the new reason. Proved by unit tests."
npx vitest run src/__tests__/sharePeopleSection.test.tsx -t '#1656'
npx vitest run src/__tests__/shareAccess.test.ts -t '#1656'

# "A named editor gets Read and Write through their own circle, a named viewer only Read, and a downgrade
# or removal withdraws Write. Proved by unit tests."
npx vitest run src/__tests__/zkPrivateShare.test.ts -t '#1656'
npx vitest run src/__tests__/useNoteCollaboration.test.ts -t '#1656'

# "The new field survives push, pull, the peer import, the move to the private drive and an MCP edit.
# Proved by unit tests."
npx vitest run src/__tests__/noteUploadMetadata.test.ts -t '#1656 push'
npx vitest run src/__tests__/viewerShare.test.ts -t '#1656 pull'
npx vitest run src/__tests__/viewerShare.test.ts -t '#1656 peer import'
npx vitest run src/__tests__/zkMove.test.ts -t '#1656'
npx vitest run src/__tests__/viewerShare.test.ts -t '#1656 MCP edit'

# "A share without named editors uploads the same content as before. Proved by a unit test."
npx vitest run src/__tests__/noteHeaderTransitions.test.ts -t '#1656'
npx vitest run src/__tests__/contentHash.test.ts -t '#1656'

# "`share_note` accepts a person as editor for a private-drive note and refuses one for a journal-drive
# note with a clear message. Proved by unit tests."
npx vitest run src/__tests__/mcpShareTools.test.ts -t '#1656'
npx vitest run src/__tests__/shareRequest.test.ts -t '#1656'

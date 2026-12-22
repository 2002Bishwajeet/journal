#!/usr/bin/env bash
set -euo pipefail

# "The Share dialog re-reads the drive state so Editor is enabled soon after private notes are turned on and the note moves"
npx vitest run src/__tests__/useNoteOnZkDrive.test.tsx

# "An older app version that does not know editorOdinIds does not drop named editors from a header it pulls and pushes, or the new version keeps them"
npx vitest run src/__tests__/namedEditorsKept.test.ts

# "share_note's refusal distinguishes private notes off from a note that has not moved yet, as personEditorRefusal does in the app"
npx vitest run src/__tests__/mcpShareTools.test.ts -t "#1664"
npx vitest run src/__tests__/connectorMirror.test.ts -t "#1664"

# "AGENTS.md's zk-drive.live.spec.ts description names the outsider and #1656"
grep -F 'zk-drive.live.spec.ts' AGENTS.md | grep -F 'outsider' | grep -qF '#1656'
npx vitest run src/__tests__/mcpShareTools.test.ts -t "#1656"

#!/usr/bin/env bash
set -euo pipefail

LIST=src/__tests__/noteListSwipeTrash.test.tsx
ACTIONS=src/__tests__/noteListHooks.test.ts
DB=src/__tests__/trashNoteHistory.test.ts

# "Tapping the swiped row's Trash button moves the note to Trash with no dialog and shows a toast
# "Moved to Trash" with an Undo button."
npx vitest run "$LIST" -t "swiped row's Trash button moves the note with no dialog"
npx vitest run "$ACTIONS" -t "shows Moved to Trash with Undo"

# "Undo puts the note back in the folder it came from, with its pin and tags, also when it was the open note."
npx vitest run "$DB" -t "restore keeps the folder, pin and tags"
npx vitest run "$ACTIONS" -t "Undo restores the note, also when it was the open note"

# "Undo has a touch target of at least 44 px on touch screens, the toast stays at least 5 seconds, and it
# does not cover the tab bar or the New note button." The sizes and the overlap are measured in
# e2e/folders/note-list-gestures.mobile.spec.ts, which CI runs.
npx vitest run "$ACTIONS" -t "stays at least 5 seconds"
npx vitest run "$LIST" -t "44 px touch target"

# "Move to Trash in the note menu, and Delete in Trash, still ask first."
npx vitest run "$LIST" -t "row menu still asks"
npx vitest run src/__tests__/noteScreenMenu.test.tsx -t "asks before moving to Trash"
npx vitest run "$LIST" -t "Delete forever in Trash still asks"

# "A failed move says so and leaves the note in the list."
npx vitest run "$ACTIONS" -t "a failed move says so and offers no Undo"
npx vitest run "$DB" -t "rolls the note back"
npx vitest run "$DB" -t "offline"

# "Unit tests cover the move without a dialog, Undo, and the menu that still asks; the mobile e2e spec for
# the swipe is adapted."
npx vitest run "$LIST" "$ACTIONS" "$DB"
grep -q "Moved to Trash" e2e/folders/note-list-gestures.mobile.spec.ts

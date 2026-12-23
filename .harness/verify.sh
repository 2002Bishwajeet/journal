#!/usr/bin/env bash
# Acceptance contract for #1700. CI runs the adapted e2e specs.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
t() { npx vitest run "src/__tests__/$1" -t "$2"; }

# A note whose title is exactly "Untitled" shows an empty title field with the "Untitled" placeholder, so typed text
# never joins it. Leaving the field empty keeps the note "Untitled" in lists. Specs that read the title field are adapted.
t tiptapEditorTitleSync.test.tsx 'Untitled'
if grep -rnE "toHaveValue\(['\"]Untitled" e2e; then echo 'a spec still reads "Untitled" as the title value'; exit 1; fi

# Secondary text in the light theme has a contrast of at least 4.5:1 on the page and on cards: --muted-foreground gets
# the darker value dialogs already use, and text no longer uses it at reduced opacity. Icons and separators may.
t mutedText.test.ts 'muted text'

# Opening a note shows "Loading document…" only after 300 ms, in the muted text colour; the data-note-loading element
# is there from the start.
t tiptapEditorTitleSync.test.tsx 'loading text'

# The launch screen keeps the logo, the progress bar and the quip, without the "Loading" word and the bouncing dots.
t splashBootTimeout.test.tsx 'launch screen'

# The remove button of a tag has an accessible name with the tag in it, and a touch target of at least 44 px on touch
# screens; tag suggestions are at least 44 px high there. (The sizes are measured in e2e/editor/mobile-touch-targets.spec.ts, on CI.)
t tagInputReadOnly.test.tsx 'names the tag'
grep -q 'Remove tag' e2e/editor/mobile-touch-targets.spec.ts

# With reduced motion on, loading spinners keep turning; other motion stays off.
t reducedMotion.test.ts 'reduced motion'

# A photo that is uploading has rounded corners all over, and a note with only a photo says "No text" in the list, not
# "No content".
t pendingImageNode.test.ts 'rounds'
t noteListWindowing.test.ts 'No text'
if grep -rnE "[\"' ]No content[\"']" src/components e2e/ios; then echo '"No content" is still shown'; exit 1; fi

# Unit tests cover the title field, the delayed loading text and the tag button name.
npx vitest run src/__tests__/tiptapEditorTitleSync.test.tsx src/__tests__/tagInputReadOnly.test.tsx

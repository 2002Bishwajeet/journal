#!/usr/bin/env bash
# Acceptance contract for #1644. The code and its tests are in the private `native/` submodule.
set -euo pipefail
cd "$(git rev-parse --show-toplevel)"
[ -f native/web/index.ts ] || git submodule update --init native
repair() { npx vitest run native/web/__tests__/voiceRepair.test.ts -t "$1"; }

# "Each repair above has a unit test: an answer that fails today passes after the repair, and the
# result is valid under the unchanged validator."
repair 'repairs a due phrase'
repair 'repairs headings at the end, empty blocks and empty tasks'
repair 'repairs people and dates'
repair 'repairs the title and summary of a single pass'
repair 'repairs the title and summary of a wrap-up'
# The validator may export a helper, but not change a rule.
validator=web/voice/validate.ts
diff <(git -C native show "origin/main:$validator" | sed 's/^export //') <(sed 's/^export //' "native/$validator")
npx vitest run native/web/__tests__/voiceValidate.test.ts

# "An answer with invented words, a new number or dropped content still fails after the repair."
repair 'still fails after the repair'

# "An answer that is already valid comes out unchanged."
repair 'leaves a valid answer unchanged'

# "A repaired first answer isn't asked for again (no second model call)."
repair 'does not ask again'

# The formatter's own tests still pass with the repair step in place.
npx vitest run native/web/__tests__/voiceFormat.test.ts

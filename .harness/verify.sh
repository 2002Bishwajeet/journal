#!/usr/bin/env bash
set -euo pipefail

# "With a saved copy, the first render shows the photo and never the initials, also offline. Proved by a unit test."
npx vitest run src/__tests__/authorImage.test.tsx -t 'saved copy on the first render'

# "After a failed download, the photo loads when the app comes back to the foreground or online, without a restart. Proved by a unit test."
npx vitest run src/__tests__/authorImage.test.tsx -t 'after a failed download'

# "A changed photo replaces the copy, a removed one (404) goes back to initials, and another identity never sees it. Proved by unit tests."
npx vitest run src/__tests__/authorImage.test.tsx -t 'replaces the copy|removed photo|another identity'

# "Sign-out deletes the copy. Proved by a unit test."
npx vitest run src/__tests__/logoutFlush.test.ts -t 'owner photo'

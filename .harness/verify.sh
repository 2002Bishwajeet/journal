#!/usr/bin/env bash
set -euo pipefail

T=src/__tests__/settingsOwner.test.tsx

# "The account row on a phone shows OwnerImage (the photo, or the initials when there is none), the name from /pub/profile as the first line, and the address with the sync status below it."
npx vitest run "$T" -t 'account row'

# "The name is saved on the device like the photo: it shows at once at the next launch and offline, belongs to one identity, and is deleted at sign-out."
npx vitest run "$T" -t 'saved copy'
npx vitest run src/__tests__/logoutFlush.test.ts -t 'saved owner name'

# "With no public name, the row shows the address as the first line, as now."
npx vitest run "$T" -t 'no public name'

# "Settings, Account shows the same photo and name at its top, on phones and on desktop."
npx vitest run "$T" -t 'Settings, Account'

# "Unit tests cover a photo and a name, a missing name, offline with a saved copy, and sign-out."
npx vitest run "$T" src/__tests__/logoutFlush.test.ts

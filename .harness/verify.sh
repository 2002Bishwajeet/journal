#!/usr/bin/env bash
set -euo pipefail

# The rows live in the private native/ submodule, which this contract needs.
[ -f native/web/paywall/copy.ts ] || git submodule update --init native
T=native/web/__tests__/paywall.test.ts

# "On iOS the paywall has one row that names the Home Screen and Lock Screen widgets, and one that
# names locking the app, a note or a folder with Face ID or Touch ID."
npx vitest run "$T" -t "iOS rows name the widgets and the lock"

# "Each platform names only what it has: no widgets outside iOS, and the lock with the name that
# platform uses (Touch ID on a Mac, Windows Hello on Windows, fingerprint or face unlock on Android)."
npx vitest run "$T" -t "each platform names only what it has"

# "No row names a feature that is not in the app, and store screens still name no website or web price."
# The first half is the reviewer's; the store screens are checked here.
npx vitest run "$T" -t "nothing about the website"

# "The list has at most four rows, and on a 390 x 844 screen the price and the buy button are visible
# without scrolling." The test checks the row count and that the price is above the list and the buy
# button in the pinned footer.
npx vitest run "$T" -t "at most four rows"

# "Unit tests cover the rows per platform."
npx vitest run "$T" -t "benefit rows"

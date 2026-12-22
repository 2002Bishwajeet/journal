#!/usr/bin/env bash
# Acceptance contract for #1654. The gate runs it from the throttle, so it calls the tools directly.
set -euo pipefail
cd "$(dirname "$0")/.."

native_test() { cargo test --manifest-path src-tauri/Cargo.toml --locked --lib "$1"; }

# "The rules for when a picture is saved, shown and deleted are pure functions with a unit test per rule."
native_test last_screen::tests::rules
npx vitest run src/__tests__/lastScreen.test.ts -t 'the rules'

# "The stored file can't be read without the key, and a damaged file is ignored and deleted. Proved by unit tests."
native_test last_screen::tests::file

# "On a launch, `__JOURNAL_RESTORED__` is set only once the last note is shown at its scroll position,
# and the boot error screen removes the cover. Proved by unit tests."
npx vitest run src/__tests__/resumeRestore.test.ts -t 'on a launch'
npx vitest run src/__tests__/lastScreen.test.ts -t 'the boot error screen'

# Not here: the iOS build and the Simulator run ("Only once the PR is open") and the owner's iPhone check.

#!/usr/bin/env bash
set -euo pipefail

# tauri's generate_context! needs frontendDist to exist
[ -f dist/index.html ] || { mkdir -p dist && echo '<!doctype html>' > dist/index.html; }

# "latest.json carries securityFloor: a security release sets it to its own version, any other release
# copies the previous release's floor. should_install installs when the running version is below the
# floor, regardless of updatesUntil. Proved by unit tests for the floor logic."
npx vitest run src/__tests__/securityFloor.test.ts
cargo test --locked --manifest-path src-tauri/Cargo.toml security

# "A manual desktop-release.yml run that finishes a draft keeps the draft's security flag, or the
# workflow header says to set it."
npx vitest run src/__tests__/desktopRelease.test.ts -t 'finishing a draft'

# "The workflow's run: steps use env: for inputs, with no ${{ inputs.* }} interpolated into a script,
# and the floor carries forward."
npx vitest run src/__tests__/desktopRelease.test.ts -t 'inputs reach scripts through env|carries the security floor'

# "A release notes file in release-notes/."
ls release-notes/1332-*.md
npx vitest run src/__tests__/releaseNotes.test.ts

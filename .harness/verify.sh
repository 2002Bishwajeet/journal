#!/usr/bin/env bash
# Acceptance contract for #1670. The gate runs it from the throttle, so it calls the tools directly.
set -euo pipefail
cd "$(dirname "$0")/.."

# "src/hooks/useSessionPersistence.ts: call sessionRestoreDone() on every early return of restoreSession,
# so a search-link or read-only launch stops waiting and a later navigation never scrolls."
npx vitest run src/__tests__/sessionPersistence.test.ts -t '#1670'

# "src-tauri/src/last_screen.rs: launch_returns_to accepts only routes that the session persistence records,
# so /voice, /share-target, /save-shared and /open-shared never become the launch screen."
cargo test --manifest-path src-tauri/Cargo.toml --locked --lib last_screen::tests::rules_only_a_screen

# "src/lib/noteLock.ts: unlockNote's opened state is cleared when the lock is removed (setNoteLocked and
# setFolderLocked with false), so mayKeepScreen is true again without a restart."
npx vitest run src/__tests__/noteLock.test.ts -t '#1670'
npx vitest run src/__tests__/lastScreen.test.ts -t '#1670'

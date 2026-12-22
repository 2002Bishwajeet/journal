#!/usr/bin/env bash
set -euo pipefail

# The Swift boxes ("Only once the PR is open: Swift unit tests …" and "… iOS Simulator …") need a Mac:
# the ios-share job of .github/workflows/ios-safari.yml runs both (the JournalBridge tests and
# e2e/ios/bridge-check.ts). "At rest: App Group files use `FileProtectionType.complete`. Only
# `snapshot.json` uses `completeUntilFirstUserAuthentication` … excluded from iCloud backup" is only there.

# "Edits and syncs update `snapshot.json` within a few seconds; the file is valid JSON at every instant
# (atomic write). The Swift side validates against #1138's schema fixtures."
# (the Swift tests decode and re-encode the same fixture file)
npx vitest run src/__tests__/useNativeBridge.test.ts -t "writes one snapshot once edits settle"
npx vitest run src/__tests__/nativeBridge.test.ts -t "bridgeSchema.json"

# "An action written by an extension is imported exactly once, and its file is deleted only after the
# note is saved; a crash between import and delete does not duplicate (idempotent by action id)."
npx vitest run src/__tests__/useNativeBridge.test.ts -t "acks an action only after its note is saved"
npx vitest run src/__tests__/useNativeBridge.test.ts -t "never imports twice at once"
npx vitest run src/__tests__/bridgeImport.test.ts -t "imports an action once when the app stopped between saving and acking"

# "Privacy: with `redacted: true`, extensions render a generic "Open Journal"."
npx vitest run src/__tests__/nativeBridge.test.ts -t "drops every title and snippet when redacted"

# "Immediate purge: on #1138's `bridge:purge` … the app at once rewrites a redacted snapshot (or deletes
# it on sign-out and account switch) … Nothing waits for the next debounced write."
npx vitest run src/__tests__/useNativeBridge.test.ts -t "purges at once when notes turn hidden"
npx vitest run src/__tests__/useNativeBridge.test.ts -t "writes no titles when notes turn hidden during a write"
npx vitest run src/__tests__/useNativeBridge.test.ts -t "writes nothing after sign-out"

# "Queued plaintext: … List them (and `snapshot.json`) in the encryption-at-rest gap table …, keep them
# `.complete`-protected, and drain them on every launch and foreground."
grep -q 'Bridge/Actions/' AGENTS.md
grep -q 'Bridge/snapshot.json' AGENTS.md
npx vitest run src/__tests__/useNativeBridge.test.ts -t "drains"

# "Licence: the snapshot carries #1138's `license` field. When the trial has ended without a licence
# (`expired` or `none`) … (the importer also rejects them)."
npx vitest run src/__tests__/nativeBridge.test.ts -t "bridgeLicense"
npx vitest run src/__tests__/bridgeImport.test.ts -t "rejects every action"

# "Dates: the snapshot's `localDate` and `timeZone` let widgets roll "Today" over at local midnight …"
npx vitest run src/__tests__/nativeBridge.test.ts -t "the local date is"

# "Unit tests in `src/__tests__/` for the web glue with the plugin mocked: the hook calls
# `bridge_write_snapshot` / `bridge_wipe` on `bridge:purge`, and acks only after save."
npx vitest run src/__tests__/useNativeBridge.test.ts src/__tests__/nativeBridge.test.ts

# "`npm run build`, `npm run test` and `npm run lint` also pass with the private submodule absent."
# CI runs all three without the submodule. Here: the public build calls nothing.
npx vitest run src/__tests__/useNativeBridge.test.ts -t "does nothing"

# With the submodule checked out: the plugin is listed, built for iOS and answers the four commands.
if [ -f native/rust/plugins.txt ]; then
  grep -qx 'journal-bridge bridge_write_snapshot bridge_take_actions bridge_ack bridge_wipe' native/rust/plugins.txt
  grep -q 'JournalBridgePlugin' src-tauri/build.rs
fi

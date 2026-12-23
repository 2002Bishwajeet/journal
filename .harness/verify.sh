#!/usr/bin/env bash
# Acceptance contract for #1105. The widgets are Swift in the private native/ submodule, which only a Mac
# builds: those blocks need a run of the ios-share job (ios-safari.yml) that passed the named step on the very
# native commit and Simulator checks this branch points at. Start one with
#   gh workflow run ios-safari.yml --ref <branch> -f share_only=true
set -euo pipefail

REPO=2002Bishwajeet/journal
branch=$(git branch --show-current)
state() { git rev-parse "$1:native" "$1:e2e/ios" 2> /dev/null; }

# ios_share <step>...: passes when one such run passed every step.
ios_share() {
  local run id sha passed step missing
  for run in $(gh api "repos/$REPO/actions/workflows/ios-safari.yml/runs?branch=$branch&per_page=30" --jq '.workflow_runs[] | "\(.id):\(.head_sha)"'); do
    id=${run%%:*} sha=${run#*:}
    [ "$(state "$sha")" = "$(state HEAD)" ] || continue
    passed=$(gh api "repos/$REPO/actions/runs/$id/jobs" --jq '.jobs[] | select(.name == "ios-share") | .steps[] | select(.conclusion == "success") | .name')
    missing=
    for step in "$@"; do grep -qxF -- "$step" <<< "$passed" || missing=$step; done
    if [ -z "$missing" ]; then printf 'passed in run %s: %s\n' "$id" "$@"; return; fi
  done
  echo "No ios-share run of this native commit and these checks passed: $*" >&2
  return 1
}
UNIT_MAC='Test the JournalBridge Swift package (macOS)'
UNIT_IOS='Test the JournalBridge Swift package (iOS)'
WIDGETS='Add each widget, tap it from a cold start and pass midnight'
BRIDGE='Edit, queue, hide and sign out, and check the App Group files'
vitest() { node node_modules/vitest/vitest.mjs run "$@"; }

# "Today (small/medium/inline/circular), Recent (medium) and a Lock Screen "New note" (circular/rectangular) are
#  available in the widget gallery with a preview."
ios_share "$WIDGETS"

# "Taps open the right note or a new note through deep links, including from a cold start."
ios_share "$WIDGETS"
vitest src/__tests__/nativeDeepLink.test.ts src/__tests__/useNativeDeepLink.test.tsx

# "StandBy shows the small Today widget legibly at night (red-tinted accent mode renders; no low-contrast grey text)."
# The Simulator has no StandBy: the check tints the Home Screen, which draws the widget in the same accented mode.
ios_share "$WIDGETS"

# "Redacted snapshot shows no titles; signed out shows "Sign in to Journal"; a trial ended without a licence (snapshot
#  `license`, #1138) shows "Open Journal"."
ios_share "$UNIT_MAC" "$UNIT_IOS" "$BRIDGE"

# "Lock Screen (accessory) widgets mark titles with `.privacySensitive()`, so they redact while the device is locked even
#  when the snapshot is not redacted."
# Every accessory view that reads a note marks it: inline (its text) and circular (its day).
[ "$(grep -c 'privacySensitive(today.note != nil)' native/apple/JournalWidgets/TodayWidget.swift)" -ge 2 ]
ios_share "$WIDGETS"

# ""Today" rolls over at local midnight without the app: each timeline ends with an entry at the next local midnight (from
#  the snapshot's `localDate` and `timeZone`), which shows the "Write today's note" prompt until the app writes a new snapshot."
ios_share "$UNIT_MAC" "$UNIT_IOS" "$WIDGETS"

# "Widgets refresh when the snapshot changes and at most every 30 minutes otherwise."
grep -q 'policy: .after(now.addingTimeInterval(30 \* 60))' native/apple/JournalWidgets/JournalWidgets.swift
ios_share "$WIDGETS" "$BRIDGE"
vitest src/__tests__/useNativeBridge.test.ts

# "Unit tests in src/__tests__/ for the web side with the plugin mocked: not applicable on the web side beyond the bridge
#  tests; add a Swift unit test target for the snapshot decoding and the redacted view model, run in CI only if it needs no signing."
ios_share "$UNIT_MAC" "$UNIT_IOS"
vitest src/__tests__/nativeBridge.test.ts

# "Only once the PR is open: iOS Simulator (...): add each widget to the Home Screen and Lock Screen, screenshot light and
#  dark, the redacted state and the after-midnight state (set the Simulator clock), and tap each from a cold start."
ios_share "$WIDGETS" "$BRIDGE"

# "`npm run build`, `npm run test` and `npm run lint` also pass with the private submodule absent."
# CI (tests.yml) runs lint and the whole test suite without native/; here the build and the native tests do.
if [ -e native/web ]; then
  aside=$(mktemp -d ./native-aside.XXXXXX)
  mv native "$aside/native" && mkdir native
  trap 'rmdir native && mv "$aside/native" native && rmdir "$aside"' EXIT
fi
npm run build
vitest src/__tests__/nativePlugin.test.ts

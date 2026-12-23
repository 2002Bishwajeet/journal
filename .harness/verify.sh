#!/usr/bin/env bash
set -euo pipefail

# "A test fails if the Spotlight clear or the widget timeline reload is removed from the purge path in BridgeSurfaces."
# The test is XCTest in the private native/ submodule. Without a Swift toolchain, this requires that macOS CI
# (the ios-share job) passed `swift test` on the very native commit this branch points at.
if command -v swift > /dev/null; then
  (cd native/apple/JournalBridge && swift test --filter BridgeSurfacesTests)
  exit 0
fi
repo=2002Bishwajeet/journal
branch=$(git branch --show-current)
want=$(git rev-parse HEAD:native)
for run in $(gh api "repos/$repo/actions/workflows/ios-safari.yml/runs?branch=$branch&per_page=20" --jq '.workflow_runs[] | "\(.id):\(.head_sha)"'); do
  [ "$(git rev-parse "${run#*:}:native" 2> /dev/null)" = "$want" ] || continue
  passed=$(gh api "repos/$repo/actions/runs/${run%:*}/jobs" --jq '[.jobs[] | select(.name == "ios-share") | .steps[] | select(.name == "Test the JournalBridge Swift package (macOS)" and .conclusion == "success")] | length')
  [ "$passed" = 0 ] || { echo "swift test passed for native $want in run ${run%:*}"; exit 0; }
done
echo "No passing swift test for native $want: push, then gh workflow run ios-safari.yml --ref $branch -f share_only=true" >&2
exit 1

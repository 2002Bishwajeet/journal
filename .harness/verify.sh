#!/usr/bin/env bash
# Acceptance contract for #1642. Listing only: no browser starts.
set -euo pipefail
cd "$(dirname "$0")/.."
export CI=1
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
wf=.github/workflows/e2e.yml

list() { npx playwright test --list "$@" | grep -E '^\s+\[' | sed 's/^ *//' | sort; }
same() { [ -s "$2" ] && diff "$2" <(sort "$3") && echo "$1: $(wc -l <"$2") tests, each exactly once"; }

# "Every hermetic, mobile and edge spec that ran before still runs exactly once per workflow run.
# Proved by comparing `npx playwright test --list` output across the shards"
total=$(grep -oP 'npm run e2e -- --shard=\$\{\{ matrix\.shard \}\}/\K\d+' $wf)
weights=$(grep -oP "PWTEST_SHARD_WEIGHTS: '\K[0-9:]+" $wf || true)
[ "$(grep -oP '^\s+shard: \[\K[0-9, ]+(?=\])' $wf | head -1)" = "$(seq -s ', ' 1 "$total")" ]
list --project=hermetic >"$tmp/hermetic"
for i in $(seq 1 "$total"); do PWTEST_SHARD_WEIGHTS=$weights list --project=hermetic --shard="$i/$total"; done >"$tmp/hermetic-shards"
same hermetic "$tmp/hermetic" "$tmp/hermetic-shards"
list --project=mobile-chromium >"$tmp/mobile"
for i in $(grep -oP '^\s+mobile: \K\d+' $wf); do list --project=mobile-chromium --shard="$i/2"; done >"$tmp/mobile-shards"
same mobile "$tmp/mobile" "$tmp/mobile-shards"
[ "$(grep -cE '^\s+edge: true' $wf)" = 1 ]
list --project=edge | grep -c . >/dev/null
npx vitest run src/__tests__/e2eWorkflow.test.ts

# "The comments in `e2e.yml` describe the new split and caps."
grep -q 'hermetic suite split six ways' $wf
grep -q 'sum to 44 min' $wf
npx vitest run src/__tests__/e2eWorkflow.test.ts -t 'split'

# "Only once the PR is open: on its CI run the slowest hermetic shard takes at most 70% of its
# step cap." is read from the PR's CI run, not here.

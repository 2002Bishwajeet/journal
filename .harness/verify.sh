#!/usr/bin/env bash
set -euo pipefail
T=src/__tests__/workflowActionPins.test.ts

# "Each third-party action in those four workflows is pinned to the full commit SHA its present tag points to, with the version in a comment behind it."
npx vitest run "$T" -t "pins every third-party action"

# "Dependabot is set to update github-actions."
npx vitest run "$T" -t "Dependabot updates github-actions"

# "A check in the lint job or a unit test fails when a third-party action in those workflows is not pinned to a 40-character SHA."
npx vitest run "$T" -t "reports an action"

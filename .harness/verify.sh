#!/usr/bin/env bash
# Acceptance contract for #1525 (tall mermaid flowchart overflows its block, a label is missing).
# The full gate (lint, typecheck, test) and the e2e runs are CI's; this checks what each criterion needs.
set -euo pipefail
cd "$(dirname "$0")/.."
SPEC=e2e/editor/mermaid-tall-flowchart.spec.ts

# "The repro flowchart renders with every node label and edge label in place"
# (the e2e spec draws the issue's repro and checks every label; CI runs it)
test -f "$SPEC"
grep -q 'G -->|AES-256-GCM decrypt| P\[Identity, Homebase app token, shared secret\]' "$SPEC"
grep -q 'edgeLabel' "$SPEC"
# WebKit, where the bug was seen, draws svg text labels; the spec lays that path out too
grep -q 'htmlLabels: htmlLabels' packages/live-blocks/src/liveBlocks.ts
grep -q 'userAgent: SAFARI' "$SPEC"
grep -q 'createRange' "$SPEC"

# "The block's height matches the diagram; the next paragraph starts below it (desktop and 390px)"
grep -q 'width: 1280' "$SPEC"
grep -q 'width: 390' "$SPEC"

# "Short mermaid diagrams and sequence diagrams are unchanged"
# (the existing mermaid specs stay; CI runs them)
test -f e2e/editor/mermaid-labels.spec.ts
test -f e2e/editor/mermaid-reload-height.spec.ts
grep -q 'sequenceDiagram' e2e/editor/mermaid-labels.spec.ts

# "Unit test in src/__tests__/ (or packages/live-blocks/test/) for the height fitting"
grep -rlq '#1525' packages/live-blocks/test src/__tests__
npx vitest run packages/live-blocks/test/liveBlocks.test.ts packages/live-blocks/test/liveBlock.test.tsx -t '#1525'

# "e2e spec with a tall TD flowchart followed by a paragraph; CI screenshot shows no overlap"
grep -q 'flowchart TD' "$SPEC"
grep -q 'screenshot' "$SPEC"

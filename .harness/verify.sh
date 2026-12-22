#!/usr/bin/env bash
set -euo pipefail

# "Short flowchart, class and state diagrams in WebKit (SVG-label path) are checked for unchanged wrapping, or the switch is narrowed so they keep HTML labels"
# The wrapping is checked in a real WebKit by the mobile-webkit spec, which CI runs; here: the switch test, and that the spec is collected.
npx vitest run packages/live-blocks/test/liveBlocks.test.ts -t "WebKit"
npx playwright test --list --project=mobile-webkit e2e/editor/mermaid-webkit.mobile.spec.ts

# "mermaid-labels.spec.ts asserts it found labels on the SVG-label path, so it cannot pass vacuously when no foreignObject exists"
grep -q "expect(svgLabels.count).toBeGreaterThanOrEqual(minLabels)" e2e/editor/mermaid-labels.spec.ts
npx playwright test --list --project=hermetic e2e/editor/mermaid-labels.spec.ts

# "The WebKit root cause of the tall-flowchart overflow is confirmed in a real WebKit engine or on a device, and the decision log records the result"
grep -qP '\twebkit-root-cause\t.*actions/runs/[0-9]+' .harness/decisions.tsv
npx playwright test --list --project=mobile-webkit e2e/editor/mermaid-webkit.mobile.spec.ts

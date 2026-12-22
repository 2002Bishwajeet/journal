#!/usr/bin/env bash
set -euo pipefail

# "The frame's root rule wins over a block's own `:root` color-scheme, in light and in dark. Proved by a unit test on the srcdoc."
npx vitest run packages/live-blocks/test/liveBlocks.test.ts -t "color scheme over a block's own"

# "An e2e case in WebKit with the app dark, the OS light and a block containing `:root{color-scheme:light dark}` asserts the frame backdrop isn't white. CI runs it."
# Playwright runs on CI only (mobile-webkit picks up *.mobile.spec.ts); here the case must exist and be listed for WebKit.
npx playwright test --list --project=mobile-webkit e2e/editor/live-block-color-scheme.mobile.spec.ts

# "The html section of mcp/AUTHORING.md tells authors not to set `color-scheme`. Proved by an assertion in src/__tests__/mcpServer.test.ts."
npx vitest run src/__tests__/mcpServer.test.ts -t "not to set color-scheme"

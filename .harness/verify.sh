#!/usr/bin/env bash
set -euo pipefail

# "Every tool's not-signed-in reply starts with the sign-in link and contains the "Connect Journal" hint. Proved by a unit test."
npx vitest run src/__tests__/mcpFirstRun.test.ts -t "not-signed-in reply"

# "A connect tool (or prompt) opens the sign-in page again and returns the link. Proved by a unit test."
npx vitest run src/__tests__/mcpFirstRun.test.ts -t "connect_journal"

# "The download button is busy (aria-busy, "Preparing download…") and can't be clicked twice while it looks up the release, and falls back to the Releases page link when the lookup fails. Proved by a unit test."
npx vitest run src/__tests__/agentsPage.test.ts -t "busy"

# "When the address doesn't answer or isn't a Homebase, the error says so in plain words and names where to fix it (Claude → Settings → Extensions → Journal → Homebase address). Proved by a unit test of the wording."
npx vitest run src/__tests__/mcpFirstRun.test.ts -t "mistyped address"

# "The Agents page says what to do when the sign-in page doesn't show and where to fix a mistyped address, and its "click Save" matches Claude Desktop's button label per the mcpb docs. Proved by src/__tests__/agentsPage.test.ts."
npx vitest run src/__tests__/agentsPage.test.ts -t "sign-in page does not show"

# "E2e specs that assert changed copy are updated, and npm run build and npm run site:build pass."
npm run build
npm run site:build
npx playwright test --list e2e/edge/agents-page.spec.ts e2e/edge/site-launch.spec.ts
npx vitest run src/__tests__/agentsPage.test.ts

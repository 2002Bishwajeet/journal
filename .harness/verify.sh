#!/usr/bin/env bash
# Acceptance contract for #1729. The specs marked --list run on CI (agents run no browser, AGENTS.md).
set -euo pipefail

page=src/__tests__/agentReadAccessSettings.test.ts
unit() { npx vitest run "$1" -t "$2" --passWithNoTests=false; }
listed() { npx playwright test --project=hermetic --list "$1" | tee /dev/stderr | grep -qE 'Total: [1-9]'; }

# "SettingsRow on a phone puts buttons on their own line under the text, on every Settings page.
#  Switches and selects stay beside the label. Nothing changes from 768 px up."
unit src/__tests__/settingsControls.test.ts 'puts a button on its own line on a phone'

# "The page opens with one or two short sentences and the set-up link. The facts in today's paragraph [...]
#  are all still on the page, as notes under the group they belong to."
unit "$page" 'opens with a short intro and keeps every fact'

# "Order on the page: requests waiting for an answer, the one-time notices, read access, folders, sharing,
#  notes agents read, and last the removal of all access."
unit "$page" 'orders the groups'

# "Read access is one row with a switch and, below the label, the date it ends written out (7 Jan 2027,
#  in the user's locale), and one row that renews it for 30 days."
unit "$page" 'Agent access read term'

# "A folder row shows its name and its access. Tapping the name opens its notes, with a chevron that shows
#  it can open; there is no separate Notes button in front of the name."
unit "$page" 'opens a folder.s notes from its name'

# "Notes agents read shows the newest three, with a row that shows all."
unit "$page" 'shows the newest three reads'

# "Revoke agent access is a red row at the end that asks first, saying what is removed; the owner console
#  link is its own row."
unit "$page" 'asks before revoking'

# "At 390 px no text is in a column narrower than half the card, touch targets are at least 44 px, and
#  nothing scrolls sideways. The e2e spec checks this and takes screenshots of the whole page at 390 and
#  1280 px, light and dark."
listed e2e/settings/agent-access-layout.spec.ts

# "Unit tests cover the switch, renew, the confirm before revoking and showing all reads."
npx vitest run "$page" src/__tests__/agentAccessSectionLoading.test.ts

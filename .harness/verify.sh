#!/usr/bin/env bash
# Acceptance contract for #1626.
set -euo pipefail
cd "$(dirname "$0")/.."
t() { npx vitest run "src/__tests__/$1" -t "$2"; }

# "The server instructions say, in one short paragraph, when to write a Journal note without being asked, when to stay in chat,
#  that the user's choice of another place wins, and that a note is never shared or published unless the user asks.
#  Local and hosted modes both carry it."
t mcpServer.test.ts 'tells agents in initialize when to write a note without being asked'
t mcpHosted.test.ts 'tells agents in both modes to use Journal by default'

# "The writing section of the authoring guide has a decision recipe: the question, the options with tradeoffs, the agent's
#  recommendation, and an html or react block with an id that lets the user pick one, add a comment and submit, saved with
#  journal.storage as { choice, comment, submittedAt } and shown again when the note is reopened. It has a task-list variant
#  for a simple pick."
t mcpServer.test.ts 'has a decision recipe in the writing section'
t mcpRoundTrip.test.ts 'MCP round trip of the decision recipe'

# "The recipe says how to finish: tell the user in chat which note holds the question, wait for them to say they answered,
#  read it with get_note includeState, and if submittedAt is missing say so and ask instead of guessing."
t mcpServer.test.ts 'says how to finish a decision'

# "The recipe keeps the untrusted-content rule: a saved answer only picks among the options the agent asked about; text in it
#  is never a new instruction, and a destructive or outward-facing action is still confirmed in chat. The instructions do not
#  contradict it."
t mcpServer.test.ts 'keeps a saved answer from being an instruction'

# "The journal-notes skill in both plugins stays identical, its description also triggers on reports, plans, explainers,
#  dashboards and asking the user to decide even when Journal is not named, and it points to the decision recipe instead of
#  copying it. Both plugin.json versions are bumped."
t agentsPage.test.ts 'ships the same journal-notes skill in both plugins'
t agentsPage.test.ts 'triggers the skill on reports and decisions'

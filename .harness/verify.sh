#!/usr/bin/env bash
# Acceptance contract for #1610.
set -euo pipefail
cd "$(dirname "$0")/.."

SKILL=plugins/journal/skills/journal-notes/SKILL.md

# "get_authoring_guide with no section lists `writing`; get_authoring_guide section `writing` returns the new section."
grep -q '^## Writing a good note$' mcp/AUTHORING.md
grep -qE "^\s+writing: \{" src/lib/agent/tools/authoringGuide.ts
npx vitest run src/__tests__/mcpServer.test.ts -t 'writing'

# "Unit test in src/__tests__/ (or the existing mcpServer.test.ts) covers the new section id; the line-coverage check passes."
grep -q "'writing'" src/__tests__/mcpServer.test.ts
npx vitest run src/__tests__/mcpServer.test.ts -t 'authoring_guide|every line of mcp/AUTHORING.md'

# "initialize instructions mention the writing section in one clause."
grep -q 'get_authoring_guide section writing' mcp/createServer.ts

# "plugins/journal/skills/journal-notes/SKILL.md exists, valid frontmatter (name, description), and points to the guide instead of copying its content."
test -f "$SKILL"
head -1 "$SKILL" | grep -qx -- '---'
awk 'NR>1 && /^---$/ {exit} NR>1' "$SKILL" | grep -q '^name: journal-notes$'
awk 'NR>1 && /^---$/ {exit} NR>1' "$SKILL" | grep -q '^description: .*note'
grep -q 'get_authoring_guide' "$SKILL"
test "$(wc -l < "$SKILL")" -le 60
grep -q '"version": "1.13.0"' plugins/journal/.claude-plugin/plugin.json
npx vitest run src/__tests__/agentsPage.test.ts

# "No host details or private repo names in any of the text."
! grep -rniE 'yantra|mcp-gateway|pglite-cipher|/home/|systemd' mcp/AUTHORING.md mcp/createServer.ts plugins/journal plugins/journal-online release-notes/1610-*.md

# "Release note file in release-notes/ (MCP), ASD-STE100."
ls release-notes/1610-*.md >/dev/null
grep -qE '^### (New|Changed|Fixed)$' release-notes/1610-*.md

# "lint, build, related vitest pass."
npx eslint src/lib/agent/tools/authoringGuide.ts mcp/createServer.ts src/__tests__/mcpServer.test.ts src/__tests__/agentsPage.test.ts
npm run build

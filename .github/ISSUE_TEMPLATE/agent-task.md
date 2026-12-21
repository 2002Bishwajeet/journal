---
name: Agent task
about: Work the Ergane harness can pick up (label agent-ready once every section is filled in)
labels: []
---

## Goal
One paragraph: what and why.

## Scope
Files or directories the change may touch.

## Acceptance criteria
- [ ] Each box names the test or command that proves it.

## Verification
- `npm run lint && npm run typecheck && npm test`

## STOP conditions
When to stop and report instead of improvising (or "None beyond CLAUDE.md").

## Metadata
Size: S | M | L
Depends on: none
Area: src, mcp, native, src-tauri, site, functions, packages, plugins, e2e, scripts
Kind: feature | bug | mechanical
<!-- Optional: Kind: keep one value or delete the line (default feature). mechanical = a rename, move or API
     migration applied the same way everywhere; it gets a codemod-first prompt.
     Optional: Touches: shared resources this change touches, comma-separated: names from [resources] in
     .harness/config.toml (e.g. migrations) or paths/globs. Issues on the same resource never run at once.
     Without it, the paths in Scope are matched against [resources]. -->

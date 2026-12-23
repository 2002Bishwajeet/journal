# #1699 progress

Done: `fill_screen` in `src-tauri/src/lib.rs`, the `height` and `keyboard` steps in `e2e/ios/share-check.ts`, their rules and unit tests, docs, release note.

**Cause: proven** by run 51279187135 (no fix). Quote in the PR:

- First: `behavior=3` (always), `adjustedContentInset: {59, 0, 34, 0}`, frame 393x852, `contentSize: {393, 759}`.
- After WebKit reads `viewport-fit=cover`: `behavior=2` (never), insets 0, `contentSize` still 759. The Settings button ends at 725.
- Setting never again in the running app changes nothing, so the fix sets it before the first load.

**Fix:** in run 51279192580 the Security settings page fills the screen (`03-bridge-hidden.png`). `height` and `keyboard` have not measured the app yet: Journal's first launch stayed white (hung GPU process), and the widget and bridge steps failed after it. The `journal` step now starts the app again.

Next: read `height` and `keyboard` in the new ios-share run. If the warning "the first launch showed no page" is there again, the white launch is not rare: compare it with a build without `fill_screen` before calling it the Simulator.

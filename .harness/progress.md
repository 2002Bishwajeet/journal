# #1699 progress

Done: `fill_screen` in `src-tauri/src/lib.rs`, the `height` and `keyboard` steps in `e2e/ios/share-check.ts`, their rules and unit tests, docs, release note. Lint and typecheck pass locally.

Not proven yet (both runs were still going at this point):

1. **Cause.** Run 51279187135 is a diagnosis build without the fix. The step "Share a page, a text and a photo" prints `baseline native last` (the scroll view's frame, behaviour and adjustedContentInset), `baseline page` (innerHeight, dvh, lvh, safe areas), the same with `never` after the behaviour was changed in the running app, and the Settings button's place. Expected if the cause is right: baseline frame 393x852 with adjusted insets 59/34 and a 759 page. If `baseline native` shows other values, the comment on `fill_screen` and the AGENTS.md line name the wrong cause: correct them. `never` may stay short when set late, which does not disprove it. Quote these lines in the PR as the evidence. The branch it ran on is deleted; its code must not come back.
2. **Fix.** Run 51279192580 is the ios-share job on this branch. `height` and `keyboard` print the measured points. Look at `journal-keyboard`, `journal-keyboard-closed` and `journal-list-after-keyboard` in the artifact too: the editor's own height after the keyboard closes is only on the screenshot, not asserted.

The keyboard step taps fixed points and assumes no prediction bar over the keyboard. If only that step fails, check the screenshot before touching the app.

# #1106 App Intents: state

Done: the Swift code and its tests (branch of the same name in the private `native/` repo), the target script, the
release and Simulator workflows, Siri names, docs, release note, and `e2e/ios/intents-check.ts`. Main, with the
widgets (#1105), is merged into both repos. Lint, `npm run build` and the related Vitest files pass.

Run 51256780179 (red) had these causes, all fixed after it:

- `search`: a real bug. On a phone the cleanup of `?action=search` replaced the history entry the search had just pushed,
  which closed it (`useLayoutUrlActions.ts`; the same for the collaborate dialog).
- `with-text`: iOS has the Shortcuts action as one element, so the check found no Text slot. `fillText` taps along the line.
- `journal` in intents-check: only because the two `with-text` notes were missing.
- `journal` in share-check: the tap on Main came as the page appeared and was lost. `openMain` taps again.

In that run "without text", the list of actions and "Open note" passed. Siri only warns.

Next: a green `ios-share` job (`gh workflow run ios-safari.yml --ref <branch> -f share_only=true`). Not yet seen in the
Simulator: `fillText` (the slot, the typing, the tap that ends it), Search notes on its results, and the intents after
`widgets-check.ts`, which has to run before them: its widgets start on a day without a note.

Before the journal PR merges: merge the private repo's PR first, then point the `native` gitlink at its main. Delete
the branch `probe/1106` when the check is green. Owner: register the App ID `com.biswa.journal.intents` with the App
Group (src-tauri/README.md, iOS extensions); until then a release goes out without the extension.

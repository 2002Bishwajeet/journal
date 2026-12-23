# #1106 App Intents: state

Done: the Swift code and its tests (branch of the same name in the private `native/` repo, main merged), the
target script, the release and Simulator workflows, Siri names, docs, release note, and `e2e/ios/intents-check.ts`.
Lint, `npm run build` (with `native/` and with it moved aside) and `.harness/verify.sh` pass.

Next: a green `ios-share` job (`gh workflow run ios-safari.yml --ref <branch> -f share_only=true`). The first run of
the finished check is the one started after this commit. Not yet seen in the Simulator: the shortcut editor steps
(`journalActions`, `runAction`: the action list, the Text slot, Run Shortcut), Search notes, Open note and Siri's question.

If a step is red, the probe run 51245843805 (branch `probe/1106`, artifact `ios-share-1`) has a screenshot and the
element tree (`probe-*.xml`) of the app page, the editor, the late action list and Siri. A run of the probe branch with
`-f app_run=51215970482` reuses a built app and takes about 20 minutes instead of 40.

Known: Shortcuts fills its action list minutes after its first launch on a new Simulator, and not when it is killed
right after it. Without text, New note works end to end there (run 51226667847).

Before the journal PR merges: merge the private repo's PR first, then point the `native` gitlink at its main. Delete
the branch `probe/1106` when the check is green. Owner: register the App ID `com.biswa.journal.intents` with the App
Group (src-tauri/README.md, iOS extensions); until then a release goes out without the extension.

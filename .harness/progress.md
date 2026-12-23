# #1106 App Intents: state

Done: the Swift code and its tests (branch of the same name in the private `native/` repo, main merged), the
target script, the release and Simulator workflows, Siri names, docs, release note, and `e2e/ios/intents-check.ts`.
Lint, `npm run build` (with `native/` and with it moved aside) and `.harness/verify.sh` pass.

Run 51247398143 (red) had three causes, all fixed after it: a launch link to a note lost to the restored last folder
(`useSessionPersistence.ts`, a real bug), `simctl addmedia` outlasted the Appium session (photo step), and the list of
actions in the Shortcuts editor stayed empty (`startShortcuts` now waits for the index, `journalActions` opens it again).
"New note" and "Add to today" without text passed there.

Next: a green `ios-share` job (`gh workflow run ios-safari.yml --ref <branch> -f share_only=true`). Not yet seen in the
Simulator: the steps after the list of actions (`runAction`: the Text slot, Run Shortcut), Search notes, Open note and
Siri's question. If the list is still empty, read `shortcuts-index.log` in the artifact: "Reindex complete" should come
before the editor opens.

The probe run 51245843805 (branch `probe/1106`, artifact `ios-share-1`) has a screenshot and the element tree
(`probe-*.xml`) of the app page, the full action list and Siri. A run of the probe branch with
`-f app_run=51215970482` reuses a built app (without the link fix) and takes about 20 minutes instead of 40.

Before the journal PR merges: merge the private repo's PR first, then point the `native` gitlink at its main. Delete
the branch `probe/1106` when the check is green. Owner: register the App ID `com.biswa.journal.intents` with the App
Group (src-tauri/README.md, iOS extensions); until then a release goes out without the extension.

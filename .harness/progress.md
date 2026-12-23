# #1106 App Intents: state

Done: the Swift code and its tests (branch of the same name in the private `native/` repo), the target script, the
release and Simulator workflows, Siri names, docs, release note, and `e2e/ios/intents-check.ts`. Main, with the
widgets (#1105), is merged into both repos. Lint, `npm run build` and the related Vitest files pass.

Run 51274096934: every share, widgets and intents step passed, with and without text (Siri in the Simulator stayed
silent, which only warns). Only `leave` in `e2e/ios/bridge-check.ts` failed: `snapshot.json` did not have the title 5 s
after the app was left.

- Known: the app was not suspended, but had the Background role and got almost no CPU. The page's write ran the moment
  the app came back. This branch does not touch the snapshot's writer.
- Not known: what had the CPU. The widgets reload as the app is left, and the intents check runs just before; neither
  is proven. A failed `leave` now writes `leave-top.txt` and logs whether the edit came late or never.
- The limit of 5 s is #1691's, and main has it too. It was never run together with the widgets of #1105 before. Runs
  51279192580 and 51281619782 are on main without this branch: if `leave` fails there too, it is main's, and needs an
  issue of its own. Do not raise the limit here to get a green run.

Next: the result of a new `ios-share` run (`gh workflow run ios-safari.yml --ref <branch> -f share_only=true`).

Before the journal PR merges: merge the private repo's PR first, then point the `native` gitlink at its main. Delete
the branch `probe/1106` when the check is green. Owner: register the App ID `com.biswa.journal.intents` with the App
Group (src-tauri/README.md, iOS extensions); until then a release goes out without the extension.

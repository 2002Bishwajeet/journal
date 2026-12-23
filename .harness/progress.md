# #1106 App Intents: state

Done: the Swift code and its tests (branch of the same name in the private `native/` repo), the target script, the
release and Simulator workflows, Siri names, docs, release note, and `e2e/ios/intents-check.ts`. Main is merged into both
repos, up to b2dc607e here (phone search #1701, phone Back #1702, paywall #1716). Lint, `npm run build` and the related
Vitest files pass on the merge.

Simulator proof: run 51287763026 on 8d50bce2 passed every share, widgets, intents and bridge step. It is older than the
refactor of the check's helpers (01714742) and the merge of main, so the same job runs again on the merged branch.

Known: `leave` in `e2e/ios/bridge-check.ts` (`snapshot.json` has the last title within 5 s of leaving the app) fails now
and then.

- Here it failed in 51274096934 and passed in the next run, with no change to the app in between.
- It also failed in 51279192580, the branch of #1699, which has none of this branch's code and does not touch the
  snapshot's writer. Other steps had failed there before it, so one cause for both is not proven.
- It passed in 51281619782, the branch of #1700; only the widgets check failed there.
- So it is not this branch's, and needs an issue of its own. The limit is #1691's: do not raise it here to get a green
  run. A failed `leave` writes `leave-top.txt` and logs whether the edit came late or never.

Before the journal PR merges: merge the private repo's PR first, then point the `native` gitlink at its main. Delete
the branch `probe/1106` when the check is green. Owner: register the App ID `com.biswa.journal.intents` with the App
Group (src-tauri/README.md, iOS extensions); until then a release goes out without the extension. The steps on a real
iPhone are the owner's too and do not block the PR.

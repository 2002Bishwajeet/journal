# #1106 App Intents: state

Done: the Swift code and its tests (branch of the same name in the private `native/` repo), the target script, the
release and Simulator workflows, Siri names, docs, release note, and `e2e/ios/intents-check.ts`. Main is merged into both
repos, up to 87d49318 here. Lint, `npm run build` and the related Vitest files pass on the merge.

Simulator proof: run 51287763026 on 8d50bce2 passed every share, widgets, intents and bridge step. Run 51303503854 on
2dae2352 failed five steps:

- `search` and `open-note`: a real bug. iOS did not find the app for its own link (-10814) and the intent ignored that.
  The intents now hand the link to the app delegate (native 5cea1f0). Needs the next Simulator run: Swift does not
  compile on Linux.
- `sign-out`: the check looked for the Back label from before #1702. Fixed in `e2e/ios/bridge-check.ts`.
- `widgets-recent-tap`: the app hung on its first screen after a cold start. Not explained: there is no log of the app
  from that time. The same step failed on the branch of #1700 (run 51281619782), so it is not this branch's.
- `leave`: the edit reached `snapshot.json` 22.8 s after the app was left, on a Mac with a load average of 314. Also
  failed on the branches of #1699 (51301241675) and #1700 (51292966176).

The last two can fail again on a busy runner and need an issue of their own. Do not raise the limits or add a retry here
to get a green run.

Before the journal PR merges: merge the private repo's PR first, then point the `native` gitlink at its main. Delete
the branch `probe/1106` when the check is green. Owner: register the App ID `com.biswa.journal.intents` with the App
Group (src-tauri/README.md, iOS extensions); until then a release goes out without the extension. The steps on a real
iPhone are the owner's too and do not block the PR.

# #1106 App Intents: state

Done: the Swift code and its tests (branch of the same name in the private `native/` repo), the target script, the
release and Simulator workflows, Siri names, docs, release note, and `e2e/ios/intents-check.ts`. Main is merged into both
repos, up to 87d49318 here. Lint, `npm run build` and the related Vitest files pass on the merge.

Simulator proof: run 51287763026 on 8d50bce2 passed every share, widgets, intents and bridge step. Run 51319189587 on
0720ef3a passed the share and bridge steps, Open note (so the link fix of native 5cea1f0 works) and the rest of the
intents, but failed:

- `search`: iOS never started the process that runs the shortcut, so nothing called Journal. Why is not known. The check
  now runs such a shortcut once more, with a warning, and keeps `not-started-<action>.log` in the artifact: read it if
  the warning shows up again. Search notes has not run yet with the link fix.
- `widgets-lock`, and `widgets-lock-taps` after it: the check tapped the Lock Screen editor before it had drawn its
  slots. It now taps again when the list of widgets did not open.

Two failures of earlier runs passed in this one without a change and can come back on a busy runner. Neither is this
branch's: `widgets-recent-tap` (the app hung on its first screen, also on the branch of #1700, run 51281619782) and
`leave` (the edit reached `snapshot.json` too late, also on the branches of #1699 and #1700, runs 51301241675 and
51292966176). They need an issue of their own. Do not raise the limits or add a retry for them here.

Before the journal PR merges: merge the private repo's PR first, then point the `native` gitlink at its main. Delete
the branch `probe/1106` when the check is green. Owner: register the App ID `com.biswa.journal.intents` with the App
Group (src-tauri/README.md, iOS extensions); until then a release goes out without the extension. The steps on a real
iPhone are the owner's too and do not block the PR.

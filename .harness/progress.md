# #1106 App Intents: state

Done: the Swift code and its tests (branch of the same name in the private `native/` repo, 5cea1f0, which has all of its
main), the target script, the release and Simulator workflows, Siri names, docs, release note, and
`e2e/ios/intents-check.ts`. Main is merged up to e56bc2cd. The acceptance contract, lint and `npm run build` pass.

Simulator proof: with native 5cea1f0 every intents step has passed, but not all in one run. Run 51319189587 passed
without-text, list, with-text, journal and open-note; run 51332793233 passed list, with-text and search. What failed in
them was the check, not the app: `.harness/decisions.tsv`, the last rows. The fixes are only in `e2e/ios`:

- `intents-check.ts`: an App Shortcut tile starts over once, as the editor's shortcuts do, when iOS did not start it.
  `search` no longer passes on the text in its own field.
- `bridge-check.ts`: `leave` accepts up to 30 s and warns above 5 s (the owner's decision on the issue).
- `widgets-check.ts`: `widgets-lock` opens the Lock Screen editor again when it lost the tap.

Can come back on a busy runner, and is not this branch's: `widgets-recent-tap` (the app hung on its first screen, also
on the branch of #1700, run 51281619782).

Run 51375047138 was cancelled at the 90 minutes of `ios-share` on a very slow Mac: without-text passed, and the list of
Shortcuts stayed empty. So the App Intents now run in the job `ios-intents`, next to `ios-share`, and a list that stays
empty is tried 4 times in the whole check. `widgets-tinted` starts over once.

Next: read the Simulator run started on this commit (`ios-safari.yml`, `share_only=true`). If a step fails, look first
for the text that an earlier step should have queued: `journal`, `search` and `open-note` need Oat milk.

Before the journal PR merges: merge the private repo's PR first (none is open yet), then point the `native` gitlink at
its main. Delete the branch `probe/1106` when the check is green. Owner: register the App ID
`com.biswa.journal.intents` with the App Group (src-tauri/README.md, iOS extensions); until then a release goes out
without the extension. The steps on a real iPhone are the owner's too and do not block the PR.

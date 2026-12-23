# #1106 App Intents: state

Done: the Swift code and its tests (branch of the same name in the private `native/` repo), the target script, the
release and Simulator workflows, Siri names, docs, release note, and `e2e/ios/intents-check.ts`. Main, with the
widgets (#1105), is merged into both repos. Lint, `npm run build` and the related Vitest files pass.

Run 51265545622 (red; share, widgets, without-text, list and siri passed) had these causes, all fixed after it:

- `open-note`, and `edit` and `leave` in bridge-check: a real bug, and a race (they passed in run 51256780179). The
  restored last folder ran the effect of `useNativeDeepLink.ts` again while the link still looked for the note's folder,
  so the link was lost.
- `with-text`: `browser.keys(text)` holds all its keys down together, which WebDriverAgent refuses for "ll". The check
  types one by one, and ends the typing with the Done of the keyboard.
- `search` with a text: the slot is last there ("Search notes for , Text"), so the label had no second comma.
- `journal` in intents-check: only because the two `with-text` notes were missing.

Next: a green `ios-share` job (`gh workflow run ios-safari.yml --ref <branch> -f share_only=true`). Not yet seen in the
Simulator: the typed text in the slot, "Added" from a shortcut in the editor, and Search notes with its text filled in.
`widgets-check.ts` has to run before the intents: its widgets start on a day without a note.

Before the journal PR merges: merge the private repo's PR first, then point the `native` gitlink at its main. Delete
the branch `probe/1106` when the check is green. Owner: register the App ID `com.biswa.journal.intents` with the App
Group (src-tauri/README.md, iOS extensions); until then a release goes out without the extension.

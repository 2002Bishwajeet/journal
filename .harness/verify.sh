#!/usr/bin/env bash
set -euo pipefail

# The Swift side needs a Mac: the ios-intents job of .github/workflows/ios-safari.yml runs the JournalIntents
# tests and e2e/ios/intents-check.ts (the Shortcuts app and Siri in the Simulator). Only there:
#   "Shortcuts lists the three actions; the App Shortcuts phrases work in Siri …"
#   "App Shortcuts `phrases` cannot contain free-text (`String`) parameters … `$text.requestValue("What should I add?")`"
#   "Only once the PR is open: iOS Simulator … run each action from the Shortcuts app with and without text …"
#   "… plus Swift unit tests for the intent-to-action mapping."

# "Shortcuts lists the three actions; the App Shortcuts phrases work in Siri ("New note in Journal", "Add to
# today in Journal")." The app's name on the Home Screen is Journal+ or Journal Dev, so Siri needs the other one.
npx vitest run src/__tests__/nativeIdentifier.test.ts -t "answers to Journal"

# "Add to today and New note with text complete without launching the app and report "Added" in Siri; the note
# exists after the next app launch exactly once."
npx vitest run src/__tests__/bridgeImport.test.ts -t "makes a new note from the text"
npx vitest run src/__tests__/bridgeImport.test.ts -t "appends to today's daily note, making it once"
npx vitest run src/__tests__/bridgeImport.test.ts -t "imports an action once when the app stopped between saving and acking"

# "Search opens the app on the search results for the query." The links are the ones the Swift tests expect of
# the intent (src/__tests__/fixtures/nativeBridge.json).
npx vitest run src/__tests__/nativeDeepLink.test.ts -t "reads the search links of the iOS intent"
npx vitest run src/__tests__/useLayoutUrlActionsDeepLink.test.tsx -t "opens the search with the query"

# "With the app lock on, intents that read titles say "Unlock Journal first"; writes still queue."
npx vitest run src/__tests__/nativeBridge.test.ts -t "drops every title and snippet when redacted"

# "Unit tests in src/__tests__/ for the web side with the plugin mocked: queue-action creation and idempotency
# (covered by the bridge tests) …"
npx vitest run src/__tests__/useNativeBridge.test.ts src/__tests__/nativeBridge.test.ts src/__tests__/bridgeImport.test.ts

# "`npm run build`, `npm run test` and `npm run lint` also pass with the private submodule absent." CI runs all
# three without it. Here: the public build calls nothing.
npx vitest run src/__tests__/useNativeBridge.test.ts -t "does nothing"

# With the submodule checked out: the extension is a target of its own and the app has the intents that open it.
if [ -f native/apple/targets.json ]; then
  node -e 'const t = require("./native/apple/targets.json"); if (!t.some((x) => x.name === "IntentsExtension" && x.bundleIdSuffix === "intents")) throw new Error("no IntentsExtension target")'
  test -f native/apple/JournalIntents/Package.swift
fi

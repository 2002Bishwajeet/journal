#!/usr/bin/env bash
set -euo pipefail

# "The import mapping is right for text, a URL, text with a URL, and an image. Proved by unit tests."
npx vitest run src/__tests__/shareExtension.test.ts -t "import mapping"

# "A pending share is deleted only after its note is saved. Proved by a unit test."
npx vitest run src/__tests__/shareExtension.test.ts -t "deletes a share only after its note is saved"

# "The extension is registered in the iOS target list with the App Group, and `npm run build`,
# `npm run test` and `npm run lint` also pass with the private submodule absent."
# CI runs lint, typecheck and every test without the submodule. Here: the public build ignores the
# plugin, the release signs the extension, and the submodule (when checked out) registers it.
npx vitest run src/__tests__/shareExtension.test.ts -t "public build"
npx vitest run src/__tests__/iosExtensionSigning.test.ts src/__tests__/ascProfile.test.ts
if [ -f native/apple/targets.json ]; then
  node -e '
    const t = JSON.parse(require("fs").readFileSync("native/apple/targets.json", "utf8"));
    if (!t.some((x) => x.name === "ShareExtension" && x.type === "app_extension")) throw new Error("ShareExtension is not in native/apple/targets.json");
  '
  grep -q '<string>group.id.biswa.journal</string>' native/apple/ShareExtension/ShareExtension.entitlements
fi

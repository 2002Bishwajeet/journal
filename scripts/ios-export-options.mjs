/**
 * The ExportOptions.plist of an App Store upload. `profiles` ({ bundle ID: profile UUID }) signs the
 * app and each extension in it by hand; without it Xcode signs automatically.
 */
export function exportOptions(profiles) {
  const signing =
    profiles &&
    `
  <key>signingCertificate</key>
  <string>Apple Distribution</string>
  <key>provisioningProfiles</key>
  <dict>${Object.entries(profiles)
    .map(([bundleId, uuid]) => `\n    <key>${bundleId}</key>\n    <string>${uuid}</string>`)
    .join('')}
  </dict>`;
  return `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0">
<dict>
  <key>destination</key>
  <string>upload</string>${signing || ''}
</dict>
</plist>
`;
}

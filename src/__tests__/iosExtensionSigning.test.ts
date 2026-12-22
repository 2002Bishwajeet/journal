/** #1018: the App Store export signs the app and each premium extension with its own profile. */
import { describe, expect, it } from 'vitest';
import { exportOptions } from '../../scripts/ios-export-options.mjs';

describe('ExportOptions.plist', () => {
  it('names the profile of the app and of each extension', () => {
    const plist = exportOptions({ 'com.biswa.journal': 'uuid-app', 'com.biswa.journal.share': 'uuid-share' }).replace(/\s*\n\s*/g, '');
    expect(plist).toContain(
      '<key>provisioningProfiles</key><dict><key>com.biswa.journal</key><string>uuid-app</string><key>com.biswa.journal.share</key><string>uuid-share</string></dict>',
    );
    expect(plist).toContain('<key>signingCertificate</key><string>Apple Distribution</string>');
  });

  it('has no signing keys without profiles (an account signed in to Xcode)', () => {
    const plist = exportOptions(undefined);
    expect(plist).toContain('<string>upload</string>');
    expect(plist).not.toContain('provisioningProfiles');
    expect(plist).not.toContain('signingCertificate');
  });
});

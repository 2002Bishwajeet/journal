#!/usr/bin/env node
// Applies src-tauri/ios/ (app icon, launch screen, privacy manifest,
// entitlements) to the generated Xcode project. src-tauri/gen/apple is
// git-ignored and recreated by `tauri ios init`, so run this after every init:
// `npm run tauri:ios:init`.
//
// --release then archives, signs and uploads a build to TestFlight through the
// Apple account signed in to Xcode (`npm run tauri:ios:release`, on a Mac).
// Its CFBundleVersion is the git commit count, so each build from main is
// higher than the last; the marketing version is package.json's.
// ios-release.yml (#1304) sets both through JOURNAL_IOS_BUILD_NUMBER and
// JOURNAL_IOS_VERSION, and adds --no-sign for a dry run (build only, no upload).
// With JOURNAL_IOS_PROFILE (a profile UUID, #1336) the build signs by hand: with
// the Apple Distribution certificate in the keychain and that installed App Store
// profile, and no cloud signing. JOURNAL_IOS_EXTENSION_PROFILES (#1018) is the same for the
// premium extensions, as {"<bundle ID>":"<uuid>"}: native:ios:targets leaves out one not in it.
import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { checkEntitlements } from './ios-entitlements.mjs';
import { exportOptions } from './ios-export-options.mjs';

const GEN = 'src-tauri/gen/apple';
const ENTITLEMENTS = 'journal_iOS/journal_iOS.entitlements';
const run = (cmd, args) => execFileSync(cmd, args, { stdio: 'inherit' });

// #1340: the checked-in names are "Journal Dev" so a local build can't pass for the store app.
// Only the release workflow (JOURNAL_RELEASE_BUILD=1) builds as "Journal" / "Journal+".
const release = process.env.JOURNAL_RELEASE_BUILD === '1';
if (release) {
  const plist = 'src-tauri/Info.ios.plist';
  writeFileSync(plist, readFileSync(plist, 'utf8').replaceAll('<string>Journal Dev</string>', '<string>Journal+</string>'));
}
if (!existsSync(GEN)) {
  run('npx', ['tauri', 'ios', 'init', '--ci', ...(release ? ['--config', JSON.stringify({ productName: 'Journal' })] : [])]);
}
// Replace Tauri's placeholder icon set rather than merge into it.
rmSync(`${GEN}/Assets.xcassets/AppIcon.appiconset`, { recursive: true, force: true });
cpSync('src-tauri/ios', GEN, { recursive: true });
// Re-run XcodeGen so the project picks up the copied PrivacyInfo.xcprivacy.
run('xcodegen', ['generate', '--spec', `${GEN}/project.yml`]);
// XcodeGen rewrites the entitlements file from project.yml, which Tauri's
// template leaves empty: copy ours back, or Universal Links are gone (#1326).
cpSync(`src-tauri/ios/${ENTITLEMENTS}`, `${GEN}/${ENTITLEMENTS}`);
// XcodeGen just dropped any premium extension targets: add them back.
// The targets script adds its App Group to the entitlements above. It gives the extensions
// these versions: App Store Connect wants the app's.
const build = (process.env.JOURNAL_IOS_BUILD_NUMBER ||= execFileSync('git', ['rev-list', '--count', 'HEAD']).toString().trim());
const version = (process.env.JOURNAL_IOS_VERSION ||= JSON.parse(readFileSync('package.json', 'utf8')).version);
run('npm', ['run', 'native:ios:targets']);
checkEntitlements(`${GEN}/${ENTITLEMENTS}`);

if (process.argv.includes('--release')) {
  const noSign = process.argv.includes('--no-sign');
  const profile = !noSign && process.env.JOURNAL_IOS_PROFILE;
  if (profile) {
    // `tauri ios build` takes the export's signingStyle from CODE_SIGN_STYLE. XcodeGen
    // regenerated this file above, so the edit doesn't pile up.
    const pbxproj = `${GEN}/journal.xcodeproj/project.pbxproj`;
    const signed = readFileSync(pbxproj, 'utf8')
      .replace(/^[ \t]*(CODE_SIGN_STYLE|PROVISIONING_PROFILE_SPECIFIER) = .*;\n/gm, '')
      .replace(
        /^([ \t]*)CODE_SIGN_IDENTITY = .*;$/gm,
        `$1CODE_SIGN_IDENTITY = "Apple Distribution";\n$1CODE_SIGN_STYLE = Manual;\n$1PROVISIONING_PROFILE_SPECIFIER = "${profile}";`,
      );
    if (!signed.includes('CODE_SIGN_STYLE = Manual;')) throw new Error(`No CODE_SIGN_IDENTITY in ${pbxproj} to sign by hand`);
    writeFileSync(pbxproj, signed);
  }
  // `tauri ios build` adds method, teamID and signingStyle; destination=upload makes
  // the export send the build to App Store Connect instead of writing an IPA. By
  // hand, the export takes its certificate and profile from here.
  // `tauri ios build` signs the archived extensions with their own entitlements before the export.
  const profiles = profile && { 'com.biswa.journal': profile, ...JSON.parse(process.env.JOURNAL_IOS_EXTENSION_PROFILES || '{}') };
  writeFileSync(`${GEN}/ExportOptions.plist`, exportOptions(profiles));
  run('npx', [
    'tauri', 'ios', 'build',
    '--export-method', 'app-store-connect',
    '--config', JSON.stringify({ version, bundle: { iOS: { bundleVersion: build } } }),
    ...(noSign ? ['--no-sign'] : []),
  ]);
}

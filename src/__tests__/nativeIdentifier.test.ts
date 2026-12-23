import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const read = (file: string) => readFileSync(new URL(`../../${file}`, import.meta.url), 'utf8');

describe('native app identifier', () => {
  const { identifier } = JSON.parse(read('src-tauri/tauri.conf.json')) as { identifier: string };

  it('is the App Store bundle id', () => {
    expect(identifier).toBe('com.biswa.journal');
  });

  it('matches the Android namespace, applicationId and MainActivity package', () => {
    const gradle = read('src-tauri/gen/android/app/build.gradle.kts');
    expect(gradle).toContain(`namespace = "${identifier}"`);
    expect(gradle).toContain(`applicationId = "${identifier}"`);
    const activity = read(
      `src-tauri/gen/android/app/src/main/java/${identifier.replaceAll('.', '/')}/MainActivity.kt`,
    );
    expect(activity).toMatch(new RegExp(`^package ${identifier.replaceAll('.', '\\.')}$`, 'm'));
  });

  it('answers to Journal in a Siri phrase, whatever the Home Screen name is (#1106)', () => {
    const names = read('src-tauri/Info.ios.plist').match(/<key>INAlternativeAppNames<\/key>\s*<array>([\s\S]*?)<\/array>/)?.[1];
    expect(names).toMatch(/<key>INAlternativeAppName<\/key>\s*<string>Journal<\/string>/);
  });
});

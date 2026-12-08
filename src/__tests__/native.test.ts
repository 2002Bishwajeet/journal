// @vitest-environment happy-dom
import { afterEach, describe, expect, it } from 'vitest';
import { clearMocks, mockWindows } from '@tauri-apps/api/mocks';
import { isMainWindow, isNativeApp, nativePlatform, publicOrigin } from '@/lib/native';

describe('isNativeApp', () => {
  afterEach(() => {
    delete window.__JOURNAL_NATIVE__;
  });

  it('is false on the web', () => {
    expect(isNativeApp()).toBe(false);
    expect(nativePlatform()).toBeNull();
  });

  it.each(['macos', 'windows', 'linux', 'ios', 'android'] as const)('is true with the platform the shell set (%s)', (platform) => {
    window.__JOURNAL_NATIVE__ = { platform, plugins: [] };
    expect(isNativeApp()).toBe(true);
    expect(nativePlatform()).toBe(platform);
  });
});

describe('isMainWindow (#1571)', () => {
  afterEach(() => clearMocks());

  it('is true on the web and in the main window', () => {
    expect(isMainWindow()).toBe(true);
    mockWindows('main', 'capture');
    expect(isMainWindow()).toBe(true);
  });

  it('is false in the quick capture window, which is not granted deep links or notifications', () => {
    mockWindows('capture', 'main');
    expect(isMainWindow()).toBe(false);
  });
});

describe('publicOrigin', () => {
  afterEach(() => {
    delete window.__JOURNAL_NATIVE__;
  });

  it('is this origin on the web, so dev and preview links stay on their own host', () => {
    expect(publicOrigin()).toBe(window.location.origin);
  });

  it.each(['macos', 'windows', 'linux', 'ios', 'android'] as const)('is journal.cloudx.run in the native app, not its localhost origin (%s)', (platform) => {
    window.__JOURNAL_NATIVE__ = { platform, plugins: [] };
    expect(publicOrigin()).toBe('https://journal.cloudx.run');
  });
});

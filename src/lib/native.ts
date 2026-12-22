import type { InvokeArgs } from '@tauri-apps/api/core';
import { permissionReturnLink, permissionReturnRoute } from '@/lib/permissionReturn';
import { uint8ArrayToBase64 } from '@/lib/utils';

// The Tauri shell's initialization script (src-tauri/src/lib.rs) sets
// `window.__JOURNAL_NATIVE__` before any app code runs. The web never sets it.
export type NativePlatform = 'macos' | 'windows' | 'linux' | 'ios' | 'android';

declare global {
  interface Window {
    /** `plugins`: the premium Tauri plugins from the private native/ submodule (the init script always sets it; optional so tests can fake a platform alone). */
    __JOURNAL_NATIVE__?: { platform: NativePlatform; plugins?: string[] };
    __TAURI_INTERNALS__?: { invoke(command: string, args: object): Promise<unknown> };
  }
}

/** The native app's platform, or null on the web. */
export function nativePlatform(): NativePlatform | null {
  // Node-environment tests render components with no window.
  if (typeof window === 'undefined') return null;
  return window.__JOURNAL_NATIVE__?.platform ?? null;
}

/** True inside the desktop or mobile app, false in a browser. */
export function isNativeApp(): boolean {
  return nativePlatform() !== null;
}

/**
 * False in the desktop app's quick capture window (#1014), which loads the app too. Only the
 * main window is granted the deep-link and notification commands, so only it follows them (#1571).
 */
export function isMainWindow(): boolean {
  const internals = (window as { __TAURI_INTERNALS__?: { metadata?: { currentWindow?: { label: string } } } }).__TAURI_INTERNALS__;
  return (internals?.metadata?.currentWindow?.label ?? 'main') === 'main';
}

/** True when the native app has the premium plugin `name`; always false on the web. */
export function hasNativePlugin(name: string): boolean {
  return window.__JOURNAL_NATIVE__?.plugins?.includes(name) ?? false;
}

/**
 * Runs `command` of the premium plugin `plugin`. Resolves to `undefined` without
 * calling anything when the plugin is absent (the public build, or the web).
 */
export async function invokeNative<T>(plugin: string, command: string, args?: InvokeArgs): Promise<T | undefined> {
  if (!hasNativePlugin(plugin)) return undefined;
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(`plugin:${plugin}|${command}`, args);
}

/** The in-app product name on every platform; only the iOS/Android home-screen name (Info.ios.plist, Android strings.xml) adds the "+". */
export const APP_NAME = "Journal";

/** The hosted app. Links for other people point here from the native app. */
export const PUBLIC_ORIGIN = 'https://journal.cloudx.run';

/**
 * The origin of links the app hands to other people (share, folder and feed links).
 * The native app's own origin is `http://localhost:<PORT>` (src-tauri/src/lib.rs), so
 * it uses the hosted app; the web uses its own origin, so dev and preview keep theirs.
 */
export function publicOrigin(): string {
  return isNativeApp() ? PUBLIC_ORIGIN : window.location.origin;
}

// Native plugins, called through Tauri's IPC. `browser` is ours (src-tauri/plugins/browser):
// SFSafariViewController and ASWebAuthenticationSession on iOS, Custom Tabs on Android.
// `opener` is Tauri's, for the default browser on desktop.
async function invoke<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<T>(cmd, args);
}

/**
 * Native app: saves `blob` as `filename` where the user picks, through our `export` plugin
 * (src-tauri/plugins/export): a Save dialog on desktop, the share sheet on iOS and Android.
 * Resolves to false when the user cancels. The bytes go as base64: Android's IPC carries JSON only.
 */
export async function saveFile(blob: Blob, filename: string): Promise<boolean> {
  const data = uint8ArrayToBase64(new Uint8Array(await blob.arrayBuffer()));
  return invoke<boolean>('plugin:export|save', { name: filename, data });
}

/**
 * Native app: shares `text` through our `export` plugin's centred system share sheet. The web view's
 * `navigator.share` anchors the iOS sheet to the tapped button and clips it. Resolves to false when
 * the user closes the sheet.
 */
export async function shareText(text: string, title?: string): Promise<boolean> {
  return invoke<boolean>('plugin:export|share_text', { text, title });
}

/**
 * The http(s) URL `href` points at when the native app should open it outside its
 * web view, else null. Null for the app's own pages, and for a link that comes back
 * to the app (a query value starting with the app's origin, like the owner
 * console's extend-permissions `return`): an in-app browser can't hand that return
 * back, so it stays a navigation of the web view.
 */
export function externalUrl(href: string | URL | undefined | null): string | null {
  if (!href) return null;
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return null;
  }
  const { origin } = window.location;
  if (url.protocol !== 'https:' && url.protocol !== 'http:') return null;
  if (url.origin === origin || [...url.searchParams.values()].some((v) => v.startsWith(origin))) return null;
  return url.href;
}

/** The owner console's extend-permissions page, which asks the owner to approve more access for the app. */
const isPermissionGrantUrl = (url: string) => new URL(url).pathname === '/owner/appupdate';

/** Runs the system auth session on `url` (iOS) and resolves to the URL it comes back to, or null when the sheet is closed. */
async function authenticate(url: string): Promise<URL | null> {
  const result = await invoke<{ url?: string } | null>('plugin:browser|authenticate', {
    url,
    callbackScheme: AUTH_SCHEME,
  });
  return result?.url ? new URL(result.url) : null;
}

/**
 * Opens a link outside the app's web view: an in-app browser sheet on iOS and
 * Android (SFSafariViewController, Custom Tabs), the default browser on desktop.
 * An extend-permissions page on iOS runs in an auth session instead, which hands
 * the `journal://permissions/return` link back so the app resumes where it left.
 */
export async function openExternal(url: string): Promise<void> {
  const platform = nativePlatform();
  if (platform === 'ios' && isPermissionGrantUrl(url)) {
    const back = await authenticate(url);
    const route = back && permissionReturnRoute(back.href);
    if (route) window.location.replace(route);
  } else if (platform === 'ios' || platform === 'android') await invoke('plugin:browser|open_url', { url });
  else await invoke('plugin:opener|open_url', { url });
}

/**
 * Native app: every external http(s) link, whether an anchor or `window.open`,
 * opens through `openExternal` instead of navigating the app's own web view.
 * Links inside an editable note are left to the editor, which opens them with
 * `window.open` (TipTap's Link `openOnClick`). Does nothing on the web.
 */
export function routeExternalLinks(): void {
  if (!isNativeApp()) return;

  const open = window.open.bind(window);
  window.open = (target, ...rest) => {
    const url = externalUrl(target);
    if (!url) return open(target, ...rest);
    void openExternal(url).catch((err: unknown) => console.error('[native] Failed to open link:', err));
    return null;
  };

  document.addEventListener('click', (event) => {
    if (event.defaultPrevented || event.button !== 0) return;
    const anchor = (event.target as Element | null)?.closest?.('a[href]');
    if (!(anchor instanceof HTMLAnchorElement) || anchor.closest('[contenteditable="true"]')) return;
    const url = externalUrl(anchor.href);
    if (!url) return;
    event.preventDefault();
    window.open(url);
  });
}

/** The YouAuth callback scheme. The deep-link plugin registers it (tauri.conf.json). */
const AUTH_SCHEME = 'journal';

/**
 * Whether sign-in runs in a system auth session that returns to the app on a
 * `journal://` link: ASWebAuthenticationSession on iOS, Custom Tabs on Android,
 * the default browser on macOS. Windows and Linux keep it in the web view: a
 * `journal://` link there starts a second copy of the app, which can't take the
 * asset server's port.
 */
function signsInOutsideApp(): boolean {
  const platform = nativePlatform();
  return platform === 'ios' || platform === 'android' || platform === 'macos';
}

/** Where the identity sends the browser back to once the user approves sign-in. */
export function authCallbackUrl(): string {
  return signsInOutsideApp() ? `${AUTH_SCHEME}://auth/finalize` : `${window.location.origin}/auth/finalize`;
}

/**
 * Sends the user to the identity's YouAuth authorize page. In the web view (web,
 * Windows, Linux) that is a navigation. On iOS the auth session hands back the
 * `journal://auth/finalize?...` URL and the app opens /auth/finalize with its
 * query. On Android and macOS the same URL comes back as a deep link, which
 * useDeepLinks routes to /auth/finalize. Resolves without navigating when the
 * user closes the iOS sheet.
 */
export async function startSignIn(authUrl: string): Promise<void> {
  const url = new URL(authUrl);
  // The identity's authorize page is always http(s); refuse javascript: and the like.
  if (url.protocol !== 'https:' && url.protocol !== 'http:') throw new Error('Sign-in URL must be http(s)');
  authUrl = url.href;
  const platform = nativePlatform();
  if (!signsInOutsideApp()) {
    window.location.href = authUrl;
  } else if (platform === 'ios') {
    const back = await authenticate(authUrl);
    if (back) window.location.replace(`/auth/finalize${back.search}`);
  } else {
    await openExternal(authUrl);
  }
}

/**
 * The `return` of an extend-permissions page for the app page `returnUrl`. Where the page
 * opens outside the app (see `signsInOutsideApp`) that is a `journal://permissions/return` link,
 * which the app turns back into `returnUrl`'s route; else `returnUrl` itself, a web view navigation.
 */
export function permissionReturnUrl(returnUrl: string): string {
  return signsInOutsideApp() ? permissionReturnLink(returnUrl) : returnUrl;
}

/**
 * Sends the user to an extend-permissions page built with `permissionReturnUrl`: outside the
 * app on iOS, Android and macOS (the link interception above does the same for an anchor),
 * a navigation of the web view on the web, Windows and Linux.
 */
export async function startPermissionGrant(url: string): Promise<void> {
  if (isNativeApp() && externalUrl(url)) await openExternal(url);
  else window.location.assign(url);
}

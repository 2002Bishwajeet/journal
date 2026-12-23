// @vitest-environment happy-dom
/** Settings shows the identity's public photo and name (#1728), on the phone list and on the Account page. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { OWNER_NAME_KEY, OWNER_PHOTO_KEY } from '@/lib/storage';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
vi.stubGlobal('__APP_VERSION__', '1.2.3');

vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => ({ getHostIdentity: () => 'me.example.com' }) }));
vi.mock('@/components/auth/PrivateNotesBanner', () => ({ PrivateNotesBanner: () => null, PrivateNotesRow: () => null }));
vi.mock('@/hooks/auth/useJournalPermissions', () => ({ useJournalPermissions: () => null }));
vi.mock('@/hooks/useThemePreference', () => ({ useThemePreference: () => ({ theme: 'dark' }) }));
vi.mock('@/components/ui/dialog', () => ({ DialogTitle: ({ children }: { children: string }) => <h2>{children}</h2> }));
vi.mock('@/components/modals/SignOutConfirmDialog', () => ({ default: () => null }));
vi.mock('@/hooks/useAccountSettings', () => ({
  useAccountSettings: () => ({
    identity: 'me.example.com',
    syncStatus: 'idle',
    lastSyncedAt: null,
    pendingTotal: 2,
    failedTotal: 0,
  }),
}));

const { default: MobileSettings } = await import('@/components/settings/MobileSettings');
const { default: AccountSection } = await import('@/components/settings/sections/AccountSection');

const PHOTO_URL = 'https://me.example.com/pub/image';
const PROFILE_URL = 'https://me.example.com/pub/profile';
const photo = `data:image/jpeg;base64,${btoa('jpeg')}`;

/** What /pub/profile answers; a fresh Response each call. */
let profile: () => Promise<Response>;
const json = (body: unknown, status = 200) => async () => new Response(JSON.stringify(body), { status });
const offline = async (): Promise<Response> => {
  throw new TypeError('offline');
};
const fetchMock = vi.fn((url: string) =>
  url === PHOTO_URL ? Promise.resolve(new Response(new Blob(['jpeg'], { type: 'image/jpeg' }))) : profile(),
);

const saveName = (identity: string, name: string) => localStorage.setItem(OWNER_NAME_KEY, JSON.stringify({ identity, name }));
const savedName = () => JSON.parse(localStorage.getItem(OWNER_NAME_KEY) ?? 'null')?.name;

const sections = [{ id: 'account', label: 'Account', icon: () => null, Component: () => null }] as never;

let container: HTMLDivElement;
let root: Root;

const list = () =>
  createElement(MobileSettings, { sections, page: null, onPage: () => {}, onClose: () => {} });
const render = (element = list()) => act(async () => root.render(element));
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
const row = () => container.querySelector('li button')!;
/** The row's text lines, top to bottom. */
const lines = () => [...row().querySelectorAll('.truncate')].map((line) => line.textContent);

beforeEach(() => {
  fetchMock.mockClear();
  profile = json({ name: ' Frodo Baggins ' });
  vi.stubGlobal('fetch', fetchMock);
  localStorage.clear();
  localStorage.setItem('identity', 'me.example.com');
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(async () => {
  await act(async () => root.unmount());
  container.remove();
});

describe('account row (#1728)', () => {
  it('shows the photo and name, then the address and the sync status', async () => {
    await render();
    await vi.waitFor(async () => {
      await settle();
      expect(lines()).toEqual(['Frodo Baggins', 'me.example.com', '2 changes waiting']);
      expect(row().querySelector('img')?.getAttribute('src')).toBe(photo);
    });
    expect(row().getAttribute('aria-label')).toBe('Account, Frodo Baggins, me.example.com');
    expect(fetchMock).toHaveBeenCalledWith(PROFILE_URL, { cache: 'no-cache' });
    expect(savedName()).toBe('Frodo Baggins');
  });

  it.each([
    ['a 404', () => json(null, 404)],
    ['an empty name', () => json({ name: '  ' })],
    ['no name field', () => json({})],
  ])('with no public name (%s) the address is the first line, and the copy goes', async (_, answer) => {
    saveName('me.example.com', 'Old Name');
    profile = answer();
    await render();
    await settle();

    expect(lines()).toEqual(['me.example.com', '2 changes waiting']);
    expect(row().getAttribute('aria-label')).toBe('Account, me.example.com');
    expect(localStorage.getItem(OWNER_NAME_KEY)).toBeNull();
    // No photo saved yet either way: the circle holds the photo or the initials
    expect(row().querySelector('img, .rounded-full')).not.toBeNull();
  });

  it('shows the saved copy on the first render, offline too', async () => {
    saveName('me.example.com', 'Frodo Baggins');
    localStorage.setItem(OWNER_PHOTO_KEY, JSON.stringify({ identity: 'me.example.com', photo }));
    profile = offline;
    fetchMock.mockImplementationOnce(offline);
    await render();
    await settle();

    expect(lines()[0]).toBe('Frodo Baggins');
    expect(row().querySelector('img')?.getAttribute('src')).toBe(photo);
    expect(savedName()).toBe('Frodo Baggins');
  });

  it("never shows another identity's saved copy", async () => {
    saveName('sam.example.com', 'Samwise');
    profile = offline;
    await render();
    await settle();

    expect(container.textContent).not.toContain('Samwise');
    expect(lines()[0]).toBe('me.example.com');
  });

  it('keeps the saved copy when the server fails, and saves none after sign-out', async () => {
    saveName('me.example.com', 'Frodo Baggins');
    profile = json(null, 503);
    await render();
    await settle();
    expect(savedName()).toBe('Frodo Baggins');

    localStorage.clear();
    profile = json({ name: 'Frodo Baggins' });
    await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
    await settle();
    expect(localStorage.getItem(OWNER_NAME_KEY)).toBeNull();
  });
});

describe('Settings, Account (#1728)', () => {
  it('shows the photo and name at its top', async () => {
    await render(createElement(AccountSection));
    await vi.waitFor(async () => {
      await settle();
      expect(container.firstElementChild!.textContent).toBe('Frodo Baggins');
      expect(container.firstElementChild!.querySelector('img')?.getAttribute('src')).toBe(photo);
    });
  });

  it('shows the photo alone with no public name; the address stays in its row', async () => {
    profile = json(null, 404);
    await render(createElement(AccountSection));
    await settle();

    expect(container.firstElementChild!.textContent).toBe('');
    expect(container.textContent).toContain('me.example.com');
  });
});

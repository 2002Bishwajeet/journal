// @vitest-environment happy-dom
/**
 * Private notes opt-in (#1539): the sign-in asks for the zero-knowledge drive and the app's ZK key
 * only once the identity opted in, the keys are sealed at rest, and a sign-out wins over a sign-in
 * still finishing (odin-js#1089 review). IndexedDB (idb-keyval) is in memory here.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ZkKeyStorage } from '@homebase-id/js-lib/core';

const mocks = vi.hoisted(() => ({
    idb: new Map<string, unknown>(),
    storage: undefined as ZkKeyStorage | undefined,
    finalize: vi.fn(),
    idbFails: false,
}));

vi.mock('idb-keyval', () => ({
    get: async (key: string) => {
        if (mocks.idbFails && key === 'journal-zk-device-key') throw new Error('IndexedDB is gone');
        return mocks.idb.get(key);
    },
    set: async (key: string, value: unknown) => void mocks.idb.set(key, value),
    del: async (key: string) => void mocks.idb.delete(key),
    update: async (key: string, updater: (old: unknown) => unknown) => void mocks.idb.set(key, updater(mocks.idb.get(key))),
}));
vi.mock('@homebase-id/js-lib/core', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@homebase-id/js-lib/core')>();
    return {
        ...actual,
        setZkKeyStorage: (storage: ZkKeyStorage) => {
            mocks.storage = storage;
            actual.setZkKeyStorage(storage);
        },
        // The token's drive grants, from GET /auth/context: none here.
        refreshZkDriveKeys: vi.fn(async () => {}),
        getSecurityContext: vi.fn(),
    };
});
vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => client }));
vi.mock('@homebase-id/js-lib/auth', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@homebase-id/js-lib/auth')>()),
    saveEccKey: vi.fn(),
    retrieveEccKey: vi.fn(async () => ({})),
    throwAwayTheECCKey: vi.fn(),
    finalizeAuthentication: mocks.finalize,
}));

import { DotYouClient, ApiType, getSecurityContext, refreshZkDriveKeys } from '@homebase-id/js-lib/core';
import { useYouAuthAuthorization } from '@/hooks/auth/useYouAuthAuthorization';
import { zkSignInUrl } from '@/hooks/useZkOptIn';
import { JOURNAL_APP_ID, JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE } from '@/lib/homebase/config';
import { ZK_BANNER_DISMISSED_KEY } from '@/lib/storage';
import { forgetZkKeys, isZkEnabled, isZkOptedIn, loadZkStatus, optInToZk, zkAppKeySaver } from '@/lib/homebase/zk';
import { PRIVATE_NOTES_OFFER, PrivateNotesBanner, PrivateNotesRow } from '@/components/auth/PrivateNotesBanner';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const APP_KEY = Uint8Array.from({ length: 32 }, (_, i) => i + 1);
const APP_KEY_BASE64 = btoa(String.fromCharCode(...APP_KEY));
const client = new DotYouClient({ api: ApiType.App, hostIdentity: 'frodo.example.com' });

const drivesRequested = (params: { permission_request: string }) =>
    JSON.parse(JSON.parse(params.permission_request).d) as Record<string, unknown>[];

const storedEverywhere = () =>
    [...mocks.idb.values()].map((v) => (v instanceof Uint8Array ? new TextDecoder().decode(v) : String(v))).join() +
    Object.values({ ...localStorage }).join();

beforeEach(() => {
    // The device key outlives them all, as it does on a device
    for (const key of mocks.idb.keys()) if (key !== 'journal-zk-device-key') mocks.idb.delete(key);
    localStorage.clear();
    mocks.finalize.mockReset();
    vi.mocked(refreshZkDriveKeys).mockClear();
    // No token context unless a test gives one: private notes are off on every device
    vi.mocked(getSecurityContext).mockReset().mockResolvedValue({ permissionContext: { permissionGroups: [] } } as never);
});

describe('the sign-in request', () => {
    it('asks for the journal drive only, without the ZK app key, before opt-in', async () => {
        const params = await useYouAuthAuthorization().getAuthorizationParameters('https://journal.test/');

        expect(drivesRequested(params).map((d) => d.a)).toEqual([JOURNAL_DRIVE.alias]);
        expect(params).not.toHaveProperty('zk_app_key');
    });

    it('asks for the private drive as Selective Share, and the ZK app key, after opt-in', async () => {
        const params = await useYouAuthAuthorization().getAuthorizationParameters('https://journal.test/', true);

        expect(params.zk_app_key).toBe('1');
        const drives = drivesRequested(params);
        expect(drives.map((d) => d.a)).toEqual([JOURNAL_DRIVE.alias, JOURNAL_PRIVATE_DRIVE.alias]);
        // ZK drives refuse anonymous reads, subscriptions and the collaborative-channel attribute.
        expect(drives[1]).toMatchObject({ sm: 'selectiveShare' });
        expect(drives[1].r).toBeUndefined();
        expect(drives[1].s).toBeUndefined();
        expect(drives[1].at).toBeUndefined();
        // Connections are never granted it through a circle.
        expect(JSON.parse(params.permission_request).cd).not.toContain(JOURNAL_PRIVATE_DRIVE.alias);
    });
});

describe('the sign-in that turns them on', () => {
    const AUTH_URL = 'https://frodo.example.com/api/owner/v1/youauth/authorize?zk_app_key=1&state=x';
    const contextGranting = (...drives: (typeof JOURNAL_DRIVE)[]) =>
        vi.mocked(getSecurityContext).mockResolvedValue({
            permissionContext: {
                permissionGroups: [{ driveGrants: drives.map((drive) => ({ permissionedDrive: { drive, permission: [] } })) }],
            },
        } as unknown as Awaited<ReturnType<typeof getSecurityContext>>);

    it('first asks for the private drive on the extend-permissions page, which goes on to the sign-in', async () => {
        // A registered app's sign-in grants no new drive: Homebase grants drives only at registration
        contextGranting(JOURNAL_DRIVE);
        const url = new URL(await zkSignInUrl(client, AUTH_URL));

        expect(url.origin + url.pathname).toBe('https://frodo.example.com/owner/appupdate');
        expect(url.searchParams.get('appId')).toBe(JOURNAL_APP_ID);
        expect(url.searchParams.get('return')).toBe(AUTH_URL);
        const drives = JSON.parse(url.searchParams.get('d')!) as Record<string, unknown>[];
        expect(drives).toEqual([expect.objectContaining({ a: JOURNAL_PRIVATE_DRIVE.alias, sm: 'selectiveShare', ds: 'private-notes' })]);
    });

    it('signs in straight away when the token already has the private drive', async () => {
        contextGranting(JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE);

        expect(await zkSignInUrl(client, AUTH_URL)).toBe(AUTH_URL);
    });
});

describe('opting in', () => {
    it('holds for the identity that opted in, on this device', () => {
        optInToZk('Frodo.Example.com');

        expect(isZkOptedIn('frodo.example.com')).toBe(true);
        expect(isZkOptedIn('sam.example.com')).toBe(false);
        localStorage.setItem('identity', 'frodo.example.com');
        expect(isZkEnabled()).toBe(true);
        localStorage.setItem('identity', 'sam.example.com');
        expect(isZkEnabled()).toBe(false);
    });
});

describe('the ZK key storage', () => {
    it('keeps values sealed in IndexedDB, never in plain text or localStorage, and reads them back', async () => {
        await zkAppKeySaver()('frodo.example.com', APP_KEY);

        expect(storedEverywhere()).not.toContain(APP_KEY_BASE64);
        expect(Object.keys({ ...localStorage }).some((k) => k.includes('zk-app-key'))).toBe(false);
        expect(await mocks.storage!.get('zk-app-key')).toBe(APP_KEY_BASE64);
    });

    it('throws, rather than reading as missing, while there is no key to open it, and tries again after', async () => {
        await zkAppKeySaver()('frodo.example.com', APP_KEY);
        // A new page: no device key loaded yet
        vi.resetModules();
        await import('@/lib/homebase/zk');
        mocks.idbFails = true;
        await expect(mocks.storage!.get('zk-app-key')).rejects.toThrow('IndexedDB is gone');
        mocks.idbFails = false;
        expect(await mocks.storage!.get('zk-app-key')).toBe(APP_KEY_BASE64);
    });

    it('reads a value sealed under another name as missing', async () => {
        await mocks.storage!.set('zk-app-key', 'secret');
        mocks.idb.set('journal-zk:zk-drives', mocks.idb.get('journal-zk:zk-app-key'));

        expect(await mocks.storage!.get('zk-drives')).toBeNull();
    });

    it('forgets the keys on sign-out', async () => {
        await zkAppKeySaver()('frodo.example.com', APP_KEY);
        await forgetZkKeys();

        expect(await mocks.storage!.get('zk-app-key')).toBeNull();
    });

    it('drops the key of a sign-in that was still finishing when a sign-out came', async () => {
        const save = zkAppKeySaver();
        await forgetZkKeys();
        await save('frodo.example.com', APP_KEY);

        expect(await mocks.storage!.get('zk-app-key')).toBeNull();
    });
});

describe('finalizing a sign-in', () => {
    it('keeps the ZK app key the token brought, and only then counts the identity as opted in', async () => {
        mocks.finalize.mockResolvedValue({ clientAuthToken: 'dG9rZW4=', sharedSecret: 'c2VjcmV0' });
        await useYouAuthAuthorization().finalizeAuthorization('frodo.example.com', 'pk', 'salt');
        expect(isZkOptedIn('frodo.example.com')).toBe(false);

        mocks.finalize.mockResolvedValue({ clientAuthToken: 'dG9rZW4=', sharedSecret: 'c2VjcmV0', zkAppKey: APP_KEY });
        expect(await useYouAuthAuthorization().finalizeAuthorization('frodo.example.com', 'pk', 'salt')).toBe(true);
        expect(await mocks.storage!.get('zk-app-key')).toBe(APP_KEY_BASE64);
        expect(isZkOptedIn('frodo.example.com')).toBe(true);
    });

    it('keeps nothing when a sign-out came while it finished', async () => {
        mocks.finalize.mockImplementation(async () => {
            await forgetZkKeys();
            return { clientAuthToken: 'dG9rZW4=', sharedSecret: 'c2VjcmV0', zkAppKey: APP_KEY };
        });

        await useYouAuthAuthorization().finalizeAuthorization('frodo.example.com', 'pk', 'salt');
        expect(await mocks.storage!.get('zk-app-key')).toBeNull();
    });
});

describe('this device\'s private notes', () => {
    it('are off for a user who did not opt in on any device', async () => {
        localStorage.setItem('identity', 'frodo.example.com');

        expect(await loadZkStatus(client)).toBe('off');
        expect(refreshZkDriveKeys).not.toHaveBeenCalled();
    });

    it('are locked on a device that never opted in, once another device turned them on', async () => {
        localStorage.setItem('identity', 'frodo.example.com');
        vi.mocked(getSecurityContext).mockResolvedValue({
            permissionContext: { permissionGroups: [{ driveGrants: [{ permissionedDrive: { drive: JOURNAL_PRIVATE_DRIVE } }] }] },
        } as never);

        expect(await loadZkStatus(client)).toBe('locked');
        expect(isZkEnabled()).toBe(false);
    });

    it('are off while the token can not be read (offline)', async () => {
        localStorage.setItem('identity', 'frodo.example.com');
        vi.mocked(getSecurityContext).mockRejectedValue(new Error('offline'));

        expect(await loadZkStatus(client)).toBe('off');
    });

    it('are locked, so the app asks to sign in again, when the token has no ZK key', async () => {
        localStorage.setItem('identity', 'frodo.example.com');
        optInToZk('frodo.example.com');

        expect(await loadZkStatus(client)).toBe('locked');
        expect(refreshZkDriveKeys).toHaveBeenCalledWith(client);
    });
});

describe('the offer of private notes', () => {
    /** What the note list and Settings -> Account show. */
    async function renderOffer() {
        const host = document.createElement('div');
        const root = createRoot(host);
        await act(async () => {
            root.render(
                createElement(QueryClientProvider, { client: new QueryClient() }, createElement(PrivateNotesBanner), createElement(PrivateNotesRow)),
            );
        });
        // The status query settles
        await act(() => new Promise((resolve) => setTimeout(resolve)));
        const text = host.textContent;
        act(() => root.unmount());
        return text;
    }

    beforeEach(() => localStorage.setItem('identity', 'frodo.example.com'));

    it('shows the strip and the Account row in every build, with the details in the dialog', async () => {
        const text = await renderOffer();
        expect(text).toContain('Make your notes private');
        // Only the Account row shows the offer text until the strip's dialog opens
        expect(text.split(PRIVATE_NOTES_OFFER)).toHaveLength(2);
    });

    async function renderBanner() {
        const host = document.body.appendChild(document.createElement('div'));
        const root = createRoot(host);
        await act(async () => {
            root.render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(PrivateNotesBanner)));
        });
        await act(() => new Promise((resolve) => setTimeout(resolve)));
        return { host, unmount: () => act(() => root.unmount()) };
    }
    const click = (el: Element | null) => act(() => void (el as HTMLElement).click());
    const button = (root: ParentNode, name: string) =>
        root.querySelector(`button[aria-label="${name}"]`) ?? [...root.querySelectorAll('button')].find((b) => b.textContent === name) ?? null;

    it('opens the dialog from the strip, and Not now hides the strip on this device', async () => {
        localStorage.removeItem(ZK_BANNER_DISMISSED_KEY);
        const { host, unmount } = await renderBanner();
        await click(button(host, 'Make your notes private'));
        expect(document.body.textContent).toContain(PRIVATE_NOTES_OFFER);
        expect(button(document.body, 'Turn on')).not.toBeNull();
        await click(button(document.body, 'Not now'));
        expect(localStorage.getItem(ZK_BANNER_DISMISSED_KEY)).toBe('1');
        expect(host.textContent).toBe('');
        unmount();
    });

    it('hides the strip with the x', async () => {
        localStorage.removeItem(ZK_BANNER_DISMISSED_KEY);
        const { host, unmount } = await renderBanner();
        await click(host.querySelector('button[aria-label="Not now"]'));
        expect(localStorage.getItem(ZK_BANNER_DISMISSED_KEY)).toBe('1');
        expect(host.textContent).toBe('');
        unmount();
    });

    it('asks to sign in again when locked, and cannot be dismissed', async () => {
        optInToZk('frodo.example.com');
        const { host, unmount } = await renderBanner();
        expect(host.textContent).toContain('Sign in again to use private notes');
        expect(host.querySelector('button[aria-label="Not now"]')).toBeNull();
        await click(host.querySelector('button'));
        expect(button(document.body, 'Sign in again')).not.toBeNull();
        expect(button(document.body, 'Cancel')).not.toBeNull();
        expect(button(document.body, 'Not now')).toBeNull();
        unmount();
    });
});

// @vitest-environment happy-dom
/**
 * Sign-out wipes the local database, then reloads. A COMMIT returns before PGlite
 * writes it to IndexedDB, so logout() must wait for that write before it navigates,
 * or the next identity sees the previous one's notes (#1060).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createElement as h, act } from 'react';
import { createRoot } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
    calls: [] as string[],
    flush: vi.fn<() => Promise<void>>(),
}));

vi.mock('@/lib/db', () => ({
    clearAllLocalData: vi.fn(async () => { mocks.calls.push('clear'); }),
    flushToIndexedDb: mocks.flush,
    // The databases older builds left (#1731).
    deleteOtherDatabases: vi.fn(async () => { mocks.calls.push('delete-old'); }),
}));
vi.mock('@/hooks/auth/useVerifyToken', () => ({ useVerifyToken: () => ({ data: undefined, isFetchedAfterMount: false }) }));
vi.mock('@/hooks/useOnlineContext', () => ({ useOnlineContext: () => ({ isOnline: true }) }));
vi.mock('@/lib/homebase/WebPushProvider', () => ({ removeWebPush: vi.fn(async () => {}) }));
vi.mock('@/lib/yjs/unsavedEdits', () => ({ discardAllUnsavedEdits: vi.fn() }));
vi.mock('@tauri-apps/api/core', () => ({
    invoke: vi.fn(async (cmd: string) => { mocks.calls.push(cmd); }),
}));
vi.mock('idb-keyval', () => ({ del: vi.fn(async (key: string) => { mocks.calls.push(`idb-delete:${key}`); }) }));
vi.mock('@/lib/homebase/zk', () => ({ forgetZkKeys: vi.fn(async () => { mocks.calls.push('zk-forget'); }) }));

import { useAuth } from '@/hooks/auth/useAuth';
import { OWNER_NAME_KEY, OWNER_PHOTO_KEY, BOOT_STARTS_KEY } from '@/lib/storage';

async function renderLogout() {
    let logout: (() => Promise<void>) | undefined;
    function Probe() {
        logout = useAuth().logout;
        return null;
    }
    const root = createRoot(document.createElement('div'));
    await act(async () => { root.render(h(Probe)); });
    return { logout: logout!, unmount: () => act(async () => root.unmount()) };
}

describe('logout', () => {
    beforeEach(() => {
        mocks.calls.length = 0;
        mocks.flush.mockReset();
        vi.spyOn(window.location, 'replace').mockImplementation(() => { mocks.calls.push('navigate'); });
    });

    afterEach(() => {
        vi.restoreAllMocks();
    });

    it('waits for the wipe to be written to IndexedDB before it navigates', async () => {
        let finishFlush!: () => void;
        mocks.flush.mockImplementation(() => {
            mocks.calls.push('flush');
            return new Promise<void>((resolve) => { finishFlush = resolve; });
        });
        const { logout, unmount } = await renderLogout();

        const done = logout();
        await vi.waitFor(() => expect(mocks.calls).toContain('flush'));
        expect(mocks.calls).not.toContain('navigate');

        finishFlush();
        await done;
        expect(mocks.calls).toEqual(['zk-forget', 'clear', 'flush', 'delete-old', 'idb-delete:journal-query-cache', 'navigate']);
        await unmount();
    });

    it('clears the recorded starts', async () => {
        mocks.flush.mockResolvedValue();
        localStorage.setItem(BOOT_STARTS_KEY, '[{"at":1,"why":"open","steps":[]}]');
        const { logout, unmount } = await renderLogout();

        await logout();
        expect(localStorage.getItem(BOOT_STARTS_KEY)).toBeNull();
        await unmount();
    });

    it('still navigates, and logs, when the flush fails', async () => {
        mocks.flush.mockRejectedValue(new Error('flush failed'));
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        const { logout, unmount } = await renderLogout();

        await logout();
        expect(mocks.calls).toEqual(['zk-forget', 'clear', 'idb-delete:journal-query-cache', 'navigate']);
        expect(warn).toHaveBeenCalledWith(expect.stringContaining('[logout]'), expect.any(Error));
        await unmount();
    });

    it('deletes the saved owner photo (#1653)', async () => {
        mocks.flush.mockResolvedValue();
        localStorage.setItem(OWNER_PHOTO_KEY, '{}');
        const { logout, unmount } = await renderLogout();

        await logout();
        expect(localStorage.getItem(OWNER_PHOTO_KEY)).toBeNull();
        await unmount();
    });

    it('deletes the saved owner name (#1728)', async () => {
        mocks.flush.mockResolvedValue();
        localStorage.setItem(OWNER_NAME_KEY, '{}');
        const { logout, unmount } = await renderLogout();

        await logout();
        expect(localStorage.getItem(OWNER_NAME_KEY)).toBeNull();
        await unmount();
    });

    it('purges the native bridge once, before the wipe (#1138)', async () => {
        mocks.flush.mockResolvedValue();
        window.__JOURNAL_NATIVE__ = { platform: 'ios', plugins: ['journal-bridge'] };
        const { logout, unmount } = await renderLogout();

        await logout();
        delete window.__JOURNAL_NATIVE__;
        expect(mocks.calls).toEqual(['zk-forget', 'plugin:journal-bridge|bridge_wipe', 'clear', 'delete-old', 'idb-delete:journal-query-cache', 'navigate']);
        await unmount();
    });

    it('deletes the picture of the last screen on iOS before anything else (#1654)', async () => {
        mocks.flush.mockResolvedValue();
        vi.resetModules();
        window.__JOURNAL_NATIVE__ = { platform: 'ios' };
        const invoke = vi.fn(async (cmd: string, args: object) => { mocks.calls.push(`${cmd} ${JSON.stringify(args)}`); });
        window.__TAURI_INTERNALS__ = { invoke };
        vi.doMock('@/lib/native/secureStorage', () => ({ clearSecureStorage: vi.fn(), flushSecureStorage: vi.fn(async () => {}) }));
        const { logout, unmount } = await renderLogout();

        await logout();
        expect(mocks.calls[0]).toBe('plugin:journal-last-screen|keep {"keep":false}');

        delete window.__JOURNAL_NATIVE__;
        delete window.__TAURI_INTERNALS__;
        vi.doUnmock('@/lib/native/secureStorage');
        await unmount();
    });

    it('deletes the previous identity\'s query cache, and in the native app its whole keychain entry, before it navigates (#1429)', async () => {
        mocks.flush.mockResolvedValue();
        const storage = { clearSecureStorage: vi.fn(() => { mocks.calls.push('keychain-clear'); }), flushSecureStorage: vi.fn(async () => { mocks.calls.push('keychain-flush'); }) };
        vi.doMock('@/lib/native/secureStorage', () => storage);
        window.__JOURNAL_NATIVE__ = { platform: 'windows' };
        (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__ = {};
        const { logout, unmount } = await renderLogout();

        await logout();
        expect(mocks.calls).toEqual(['zk-forget', 'clear', 'delete-old', 'idb-delete:journal-query-cache', 'keychain-clear', 'keychain-flush', 'navigate']);

        // An entry that can't be deleted would sign the revoked token in again: no reload.
        mocks.calls.length = 0;
        storage.flushSecureStorage.mockRejectedValueOnce('keychain locked');
        await expect(logout()).rejects.toBe('keychain locked');
        expect(mocks.calls).not.toContain('navigate');

        delete window.__JOURNAL_NATIVE__;
        delete (window as unknown as Record<string, unknown>).__TAURI_INTERNALS__;
        vi.doUnmock('@/lib/native/secureStorage');
        await unmount();
    });
});

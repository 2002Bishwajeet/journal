import { useEffect, useState, useCallback, useMemo } from 'react';
import { DotYouClient, ApiType } from '@homebase-id/js-lib/core';
import { base64ToUint8Array } from '@homebase-id/js-lib/helpers';
import {
    logout as homebaseLogout,
    retrieveIdentity,
} from '@homebase-id/js-lib/auth';
import {
    STORAGE_KEY_AUTH_TOKEN,
    STORAGE_KEY_SHARED_SECRET,
} from '@/lib/homebase/config';
import { removeWebPush } from '@/lib/homebase/WebPushProvider';
import { forgetZkKeys } from '@/lib/homebase/zk';
import { clearReminders } from '@/lib/native/reminders';
import { emitBridgePurge } from '@/lib/native/bridge';
import { clearUserActivity } from '@/lib/native/userActivity';
import { nativePlatform } from '@/lib/native';
import { SESSION_STORAGE_KEY, TABS_STORAGE_KEY, RECENT_NOTES_KEY, RECENT_SEARCHES_KEY, OWNER_PHOTO_KEY, OWNER_NAME_KEY, BOOT_STARTS_KEY } from '@/lib/storage';
import { discardResumeState } from '@/lib/resumeRestore';
import { discardAllUnsavedEdits } from '@/lib/yjs/unsavedEdits';
import { clearSessionHint, setSessionHint } from '@/lib/sessionHint';
import { markSignedIn } from '@/lib/firstRun';
import { inTauriApp } from '@/lib/db/databaseKey';
import { QUERY_CACHE_KEY } from '@/lib/queryCache';
import { del } from 'idb-keyval';
import { useVerifyToken } from './useVerifyToken';
import { useOnlineContext } from '../useOnlineContext';


export type AuthenticationState = 'unknown' | 'anonymous' | 'authenticated';

const hasSharedSecret = () => {
    return !!localStorage.getItem(STORAGE_KEY_SHARED_SECRET);
};

/**
 * Core authentication hook.
 * Manages auth state, token validation, and provides auth utilities.
 */
export function useAuth() {
    const [authenticationState, setAuthenticationState] = useState<AuthenticationState>(
        hasSharedSecret() ? 'authenticated' : 'anonymous'
    );
    const { isOnline } = useOnlineContext();

    const getAppAuthToken = useCallback(() => {
        return localStorage.getItem(STORAGE_KEY_AUTH_TOKEN);
    }, []);

    const getSharedSecret = useCallback(() => {
        const raw = localStorage.getItem(STORAGE_KEY_SHARED_SECRET);
        if (raw) return base64ToUint8Array(raw);
        return undefined;
    }, []);

    const getIdentity = useCallback(() => {
        return retrieveIdentity();
    }, []);

    /**
     * Get a configured DotYouClient for authenticated API calls.
     * Returns null if not authenticated.
     */
    const getDotYouClient = useCallback((): DotYouClient | null => {
        const identity = getIdentity();
        if (!identity) return null;

        const headers: Record<string, string> = {};
        const authToken = getAppAuthToken();
        if (authToken) {
            headers['bx0900'] = authToken;
        }

        return new DotYouClient({
            sharedSecret: getSharedSecret(),
            api: ApiType.App,
            hostIdentity: identity,
            headers,
        });
    }, [getAppAuthToken, getSharedSecret, getIdentity]);

    // Memoize the client instance to avoid recreating it on every render
    // This ensures useQuery (in useVerifyToken) has stable dependencies
    const dotYouClient = useMemo(() => {
        return getDotYouClient();
    }, [getDotYouClient]);

    // Verify token in background
    const { data: hasValidToken, isFetchedAfterMount } = useVerifyToken(dotYouClient);

    /**
     * Log out: clear tokens and go to /, which is the landing page without the session hint (#913).
     */
    const logout = useCallback(async (): Promise<void> => {
        const client = getDotYouClient();
        if (nativePlatform() === 'ios') (await import('@/lib/native/lastScreen')).forgetLastScreen();
        await forgetZkKeys().catch((err: unknown) => console.warn('[logout] Failed to clear the ZK keys:', err));
        await clearReminders();
        await emitBridgePurge('sign-out');
        await clearUserActivity();
        if (client) {
            // Before the token ends: the server drops a device subscription only for a live token
            await removeWebPush(client);
            try {
                await homebaseLogout(client);
            } catch {
                // Ignore errors during logout
            }
        }

        // Wipe all local data on EVERY logout — including the auto-logout that fires
        // when a device is revoked from the identity console. Otherwise decrypted
        // notes (document_updates) and the full-text search_index survive in
        // IndexedDB. Dynamic import keeps the heavy PGlite db module out of the auth
        // hook's static graph (and avoids an import cycle).
        try {
            const { clearAllLocalData, deleteOtherDatabases, flushToIndexedDb } = await import('@/lib/db');
            await clearAllLocalData();
            // A COMMIT returns before PGlite writes it to IndexedDB, so the reload below
            // could drop the wipe and show this identity's notes to the next one (#1060).
            await flushToIndexedDb();
            await deleteOtherDatabases();
        } catch (err) {
            console.warn('[logout] Failed to clear local data:', err);
        }
        try {
            await caches.delete('api-cache');
        } catch {
            // Ignore cache errors
        }
        // The note lists the next identity would otherwise restore (#1429).
        try {
            await del(QUERY_CACHE_KEY);
        } catch (err) {
            console.warn('[logout] Failed to clear the query cache:', err);
        }

        localStorage.removeItem(STORAGE_KEY_SHARED_SECRET);
        localStorage.removeItem(STORAGE_KEY_AUTH_TOKEN);
        localStorage.removeItem('identity');
        // Device-local UI state that used to be wiped with the app_state table.
        localStorage.removeItem(TABS_STORAGE_KEY);
        localStorage.removeItem(SESSION_STORAGE_KEY);
        localStorage.removeItem(RECENT_NOTES_KEY);
        localStorage.removeItem(RECENT_SEARCHES_KEY);
        localStorage.removeItem(OWNER_PHOTO_KEY);
        localStorage.removeItem(OWNER_NAME_KEY);
        localStorage.removeItem(BOOT_STARTS_KEY);
        discardResumeState();
        discardAllUnsavedEdits();
        clearSessionHint();
        // The native app deletes its keychain entry, which must be gone before the reload (#1429):
        // when it can't be, this throws instead, as the reload would sign the revoked token in again.
        if (inTauriApp()) {
            const { clearSecureStorage, flushSecureStorage } = await import('@/lib/native/secureStorage');
            clearSecureStorage();
            await flushSecureStorage();
        }

        window.location.replace('/');
    }, [getDotYouClient]);

    // Every signed-in boot sets the edge's routing hint (#913): this covers a browser
    // that signed in before the hint existed, and refreshes its expiry. Sign-out keeps the
    // signed-in mark, so this device's sign-in page skips its welcome step (#1282).
    useEffect(() => {
        if (authenticationState !== 'authenticated') return;
        setSessionHint();
        markSignedIn();
    }, [authenticationState]);

    // Handle auth state transitions
    useEffect(() => {
        // If we can't create a client, we're definitely not authenticated
        if (!dotYouClient) {
            return;
        }

        // If query hasn't run yet, wait
        if (!isFetchedAfterMount) {
            return;
        }

        // Query has completed, update state based on result
        if (hasValidToken === true) {
            queueMicrotask(() => {
                setAuthenticationState((prev) => (prev === 'authenticated' ? prev : 'authenticated'));
            });
            return;
        }

        if (hasValidToken === false) {
            queueMicrotask(() => {
                setAuthenticationState((prev) => (prev === 'anonymous' ? prev : 'anonymous'));
            });

            // If we had credentials but token is invalid, log out
            // BUT only if we are online. If offline, we might just be unable to verify.
            // Actually, useVerifyToken now returns true if offline, so this blok might not be reached if offline.
            // However, as a safety net:
            if (hasSharedSecret() && isOnline) {
                logout();
            }
        }
    }, [dotYouClient, hasValidToken, isFetchedAfterMount, logout, isOnline]);

    // Keep auth state aligned when we are definitely not authenticated
    useEffect(() => {
        if (dotYouClient) return;
        queueMicrotask(() => {
            setAuthenticationState((prev) => (prev === 'anonymous' ? prev : 'anonymous'));
        });
    }, [dotYouClient]);

    return {
        authenticationState,
        isAuthenticated: authenticationState === 'authenticated',
        logout,
        getDotYouClient,
        getSharedSecret,
        getIdentity,
        getAppAuthToken,
    };
}

export default useAuth;

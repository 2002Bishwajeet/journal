import {
    getRegistrationParams,
    finalizeAuthentication,
    createEccPair,
    saveEccKey,
    retrieveEccKey,
    throwAwayTheECCKey,
    saveIdentity,
    type YouAuthorizationParams,
    type TargetDriveAccessRequest,
} from '@homebase-id/js-lib/auth';
import { DrivePermissionType } from '@homebase-id/js-lib/core';
import {
    JOURNAL_APP_ID,
    JOURNAL_APP_NAME,
    JOURNAL_APP_SLUG,
    BASE_PERMISSIONS,
    JOURNAL_DRIVE,
    JOURNAL_DRIVE_ATTRIBUTES,
    JOURNAL_PRIVATE_DRIVE,
    JOURNAL_PRIVATE_DRIVE_SLUG,
    STORAGE_KEY_AUTH_TOKEN,
    STORAGE_KEY_SHARED_SECRET,
} from '@/lib/homebase/config';
import { setSessionHint } from '@/lib/sessionHint';
import { authCallbackUrl } from '@/lib/native';
import { inTauriApp } from '@/lib/db/databaseKey';
import { zkAppKeySaver } from '@/lib/homebase/zk';

// Drive request for Journal app
export const journalDriveRequest: TargetDriveAccessRequest = {
    ...JOURNAL_DRIVE,
    name: 'Journal Notes',
    description: 'Store your personal notes and thoughts',
    permissions: [
        DrivePermissionType.Read,
        DrivePermissionType.Write,
        DrivePermissionType.React,
        DrivePermissionType.Comment,
    ],
    allowAnonymousRead: true,
    allowSubscriptions: true,
    attributes: JOURNAL_DRIVE_ATTRIBUTES,
    // Permanent address: /apps/{JOURNAL_APP_SLUG}/drives/notes
    driveSlug: 'notes',
    driveTypeSlug: 'notes',
};

// The zero-knowledge drive for private notes (#1539), asked for only after the user opts in. ZK drives
// refuse anonymous reads, subscriptions and the collaborative-channel attribute, so it has none.
export const journalPrivateDriveRequest: TargetDriveAccessRequest = {
    ...JOURNAL_PRIVATE_DRIVE,
    name: 'Journal Private Notes',
    description: 'Your private notes, encrypted with a key only your devices hold',
    permissions: [DrivePermissionType.Read, DrivePermissionType.Write],
    sharingModel: 'selectiveShare',
    // Permanent address: /apps/{JOURNAL_APP_SLUG}/drives/private-notes
    driveSlug: JOURNAL_PRIVATE_DRIVE_SLUG,
    driveTypeSlug: JOURNAL_PRIVATE_DRIVE_SLUG,
};

/**
 * Extract domain from a URL or identity string.
 */
function getDomainFromUrl(url: string): string {
    let domain = url.replace(/^https?:\/\//, '');
    domain = domain.split('/')[0];
    return domain.toLowerCase().trim();
}

/**
 * Hook for YouAuth authorization flow.
 * Handles both initiating the OAuth flow and finalizing after callback.
 */
export function useYouAuthAuthorization() {
    /**
     * Generate authorization parameters for initiating OAuth flow.
     * Creates ECC key pair, persists private key, and returns params for auth URL.
     * `zk`: the identity opted in to private notes, so ask for their drive and the app's ZK key.
     */
    const getAuthorizationParameters = async (
        returnUrl: string,
        zk = false
    ): Promise<YouAuthorizationParams> => {
        const eccKey = await createEccPair();

        // Persist key for usage on finalize
        await saveEccKey(eccKey);

        return getRegistrationParams(
            authCallbackUrl(),
            JOURNAL_APP_NAME,
            JOURNAL_APP_ID,
            JOURNAL_APP_SLUG,
            // `p` must never be empty: an empty `p` makes the owner console register a null
            // permission set, and odin-core then hides the app's drive grants from
            // /security/context, so the app looks unauthorised (#246).
            BASE_PERMISSIONS,
            undefined, // circlePermissionKeys
            zk ? [journalDriveRequest, journalPrivateDriveRequest] : [journalDriveRequest],
            [journalDriveRequest], // circleDrives
            undefined, // circles
            eccKey.publicKey,
            undefined,
            // window.location.host,
            `${JOURNAL_APP_NAME} PWA`, // clientFriendlyName
            returnUrl,
            undefined, // appCircles
            zk
        );
    };

    /**
     * Build the full auth URL with identity.
     */
    const getAuthUrl = (identity: string, params: YouAuthorizationParams): string => {
        const searchParams = new URLSearchParams();
        for (const [key, value] of Object.entries(params)) {
            if (value) searchParams.set(key, String(value));
        }
        return `https://${identity}/api/owner/v1/youauth/authorize?${searchParams.toString()}`;
    };

    /**
     * Check if the given identity is a valid Homebase identity.
     */
    const checkIdentity = async (odinId: string): Promise<boolean> => {
        if (!odinId) return false;

        const strippedIdentity = getDomainFromUrl(odinId);

        const domainRegex = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z0-9]{2,25}(?::\d{1,5})?$/i;
        const isValid = domainRegex.test(strippedIdentity || '');
        if (!isValid) return false;

        try {
            const url = `https://${strippedIdentity}/api/guest/v1/auth/ident`;
            const response = await fetch(url);
            if (!response.ok) return false;

            const validation = await response.json();
            return validation?.odinId?.toLowerCase() === strippedIdentity;
        } catch (error) {
            console.debug('[checkIdentity] Error checking identity:', error);
            return false;
        }
    };

    /**
     * Complete the authorization flow after OAuth callback.
     * Performs key exchange, saves tokens, and cleans up.
     */
    const finalizeAuthorization = async (
        identity: string,
        publicKey: string,
        salt: string
    ): Promise<boolean> => {
        const saveZkAppKey = zkAppKeySaver();
        try {
            const privateKey = await retrieveEccKey();
            if (!privateKey) throw new Error('Failed to retrieve ECC key');

            const { clientAuthToken, sharedSecret, zkAppKey } = await finalizeAuthentication(
                identity,
                privateKey,
                publicKey,
                salt
            );

            if (identity) saveIdentity(identity);
            localStorage.setItem(STORAGE_KEY_SHARED_SECRET, sharedSecret);
            localStorage.setItem(STORAGE_KEY_AUTH_TOKEN, clientAuthToken);
            // Without it the device's private notes stay locked until it signs in again; the sign-in still works.
            await saveZkAppKey(identity, zkAppKey).catch((err: unknown) => console.error('Could not keep the ZK app key:', err));
            // The native app's keychain write must land before the page navigates (#1429).
            if (inTauriApp()) await (await import('@/lib/native/secureStorage')).flushSecureStorage();
            setSessionHint();

            throwAwayTheECCKey();
            return true;
        } catch (error) {
            console.error('Auth finalization failed:', error);
            return false;
        }
    };

    return { getAuthorizationParameters, getAuthUrl, checkIdentity, finalizeAuthorization };
}

export default useYouAuthAuthorization;


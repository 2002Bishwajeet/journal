import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { getSecurityContext, type DotYouClient } from '@homebase-id/js-lib/core';
import { useDotYouClientContext } from '@/components/auth';
import { useSecurityContext } from '@/hooks/securityContext/useSecurityContext';
import { getExtendAppRegistrationUrl } from '@/hooks/auth/useMissingPermissions';
import { holdsDriveGrant } from '@/lib/agent/oldGrant';
import { journalPrivateDriveRequest, useYouAuthAuthorization } from '@/hooks/auth/useYouAuthAuthorization';
import { JOURNAL_APP_ID, JOURNAL_PRIVATE_DRIVE } from '@/lib/homebase/config';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { useSyncService } from '@/hooks/useSyncService';
import { ZK_MOVE_KEY, type ZkMoveProgress } from '@/lib/homebase/sync/zkMove';
import { loadZkStatus } from '@/lib/homebase/zk';
import { startSignIn } from '@/lib/native';

/**
 * Private notes (#1539): this device's state and the sign-in that turns them on. Turning on and
 * signing in again are the same sign-in, asking for the private drive and the app's
 * zero-knowledge key; the current token keeps working until it lands.
 */
export function useZkOptIn() {
    const client = useDotYouClientContext();
    const identity = client.getHostIdentity();
    const { getAuthorizationParameters, getAuthUrl } = useYouAuthAuthorization();
    const context = useSecurityContext().fetch.data;
    const { data: deviceStatus } = useQuery({
        queryKey: ['zk-status', identity],
        queryFn: () => loadZkStatus(client),
        // Once per launch: that is when the drive keys are refreshed from the token.
        staleTime: Infinity,
        meta: { persist: false },
        enabled: !!identity,
    });
    // Turned on from another device: the app's registration has the private drive, so this device only needs the sign-in.
    const status = deviceStatus === 'off' && context && holdsDriveGrant(context, JOURNAL_PRIVATE_DRIVE) ? 'locked' : deviceStatus;

    const signIn = async () => {
        try {
            const params = await getAuthorizationParameters(window.location.href, true);
            await startSignIn(await zkSignInUrl(client, getAuthUrl(identity, params)));
        } catch (err) {
            console.error('[zk] Could not start the sign-in:', err);
            toast.error("Couldn't start signing in. Try again.");
        }
    };

    return { status, signIn };
}

/**
 * Homebase creates and grants an app's drives only when it registers the app: the sign-in of a registered app grants
 * no new drive. So while the token has no grant on the private drive, the extend-permissions page asks for it first,
 * then goes on to the sign-in.
 */
export async function zkSignInUrl(client: DotYouClient, authUrl: string): Promise<string> {
    return holdsDriveGrant(await getSecurityContext(client), JOURNAL_PRIVATE_DRIVE)
        ? authUrl
        : getExtendAppRegistrationUrl(client.getRoot(), JOURNAL_APP_ID, [journalPrivateDriveRequest], undefined, undefined, authUrl);
}

const ZK_MOVE_SQL = 'SELECT value FROM app_state WHERE key = $1';

/** The move of the older notes to private notes (#1541), as its last run left it, and a retry. */
export function useZkMove() {
    const { syncService } = useSyncService();
    const { data } = useLiveQuery<{ value: ZkMoveProgress }>(ZK_MOVE_SQL, [ZK_MOVE_KEY], 'zk_move');
    const retry = () => {
        syncService?.moveNotesToZk().catch((err: unknown) => console.error('[zk] Could not move the notes:', err));
    };
    return { progress: data[0]?.value, retry };
}

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useDotYouClientContext } from '@/components/auth';
import { useYouAuthAuthorization } from '@/hooks/auth/useYouAuthAuthorization';
import { loadZkStatus, optInToZk, zkPrivateNotesBuilt } from '@/lib/homebase/zk';
import { startSignIn } from '@/lib/native';
import { ZK_BANNER_DISMISSED_KEY } from '@/lib/storage';

/**
 * Private notes (#1539): this device's state, the one-time opt-in banner, and the sign-in that turns
 * them on. Turning on and signing in again are the same sign-in, asking for the private drive and
 * the app's zero-knowledge key; the current token keeps working until it lands.
 */
export function useZkOptIn() {
    const client = useDotYouClientContext();
    const identity = client.getHostIdentity();
    const { getAuthorizationParameters, getAuthUrl } = useYouAuthAuthorization();
    const { data: status } = useQuery({
        queryKey: ['zk-status', identity],
        queryFn: () => loadZkStatus(client),
        // Once per launch: that is when the drive keys are refreshed from the token.
        staleTime: Infinity,
        meta: { persist: false },
        // Without the build flag there is no status, so neither the banner nor Settings shows.
        enabled: zkPrivateNotesBuilt() && !!identity,
    });
    const [bannerDismissed, setBannerDismissed] = useState(() => localStorage.getItem(ZK_BANNER_DISMISSED_KEY) === '1');

    const signIn = async () => {
        try {
            optInToZk(identity);
            const params = await getAuthorizationParameters(window.location.href, true);
            await startSignIn(getAuthUrl(identity, params));
        } catch (err) {
            console.error('[zk] Could not start the sign-in:', err);
            toast.error("Couldn't start signing in. Try again.");
        }
    };

    return {
        status,
        bannerDismissed,
        dismissBanner: () => {
            localStorage.setItem(ZK_BANNER_DISMISSED_KEY, '1');
            setBannerDismissed(true);
        },
        signIn,
    };
}

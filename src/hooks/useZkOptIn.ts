import { useQuery } from '@tanstack/react-query';
import { toast } from 'sonner';
import { useDotYouClientContext } from '@/components/auth';
import { useYouAuthAuthorization } from '@/hooks/auth/useYouAuthAuthorization';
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
    const { data: status } = useQuery({
        queryKey: ['zk-status', identity],
        queryFn: () => loadZkStatus(client),
        // Once per launch: that is when the drive keys are refreshed from the token.
        staleTime: Infinity,
        meta: { persist: false },
        enabled: !!identity,
    });

    const signIn = async () => {
        try {
            const params = await getAuthorizationParameters(window.location.href, true);
            await startSignIn(getAuthUrl(identity, params));
        } catch (err) {
            console.error('[zk] Could not start the sign-in:', err);
            toast.error("Couldn't start signing in. Try again.");
        }
    };

    return { status, signIn };
}

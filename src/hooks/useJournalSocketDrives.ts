import type { TargetDrive } from '@homebase-id/js-lib/core';
import { JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE, JOURNAL_CONNECTOR_DRIVE } from '@/lib/homebase/config';
import { isZkEnabled } from '@/lib/homebase/zk';
import { useSecurityContext } from '@/hooks/securityContext/useSecurityContext';
import { useHasConnectorDrive } from '@/hooks/securityContext/useHasConnectorDrive';

// Private notes (#1540): the zero-knowledge drive's events reach a device holding the app key.
// The "no subscriptions" of a ZK drive is the drive's allowSubscriptions (followers' data
// subscriptions); the app socket only needs Read on each drive it names (odin-core
// EstablishConnectionOptions.ApplyTo), which the ZK sign-in that opts the identity in grants.
// The connector drive (#1543), once the app may use it: an agent's write there starts a connector
// pass, which takes the write in.
// Indexed by zk + 2 * connector
const WS_DRIVES = [
    [JOURNAL_DRIVE],
    [JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE],
    [JOURNAL_DRIVE, JOURNAL_CONNECTOR_DRIVE],
    [JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE, JOURNAL_CONNECTOR_DRIVE],
];

/**
 * The drives of the app's one socket (#1599). js-lib keeps the drives of the socket's first
 * subscriber and refuses every later one with other drives, so each subscriber on it passes these,
 * and none subscribes before the security context says which drives the app holds: undefined until then.
 */
export const useJournalSocketDrives = (): TargetDrive[] | undefined => {
    const loaded = !!useSecurityContext().fetch.data;
    const connector = useHasConnectorDrive();
    return loaded ? WS_DRIVES[Number(isZkEnabled()) + 2 * Number(connector)] : undefined;
};

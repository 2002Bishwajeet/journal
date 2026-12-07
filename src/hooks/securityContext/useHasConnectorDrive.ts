import { JOURNAL_CONNECTOR_DRIVE } from '@/lib/homebase/config';
import { holdsDriveGrant } from '@/lib/agent/oldGrant';
import { useSecurityContext } from './useSecurityContext';

/**
 * The app holds the connector drive (#1543), granted once the owner allows it in Settings → Agent
 * access. Read from the drive grants, not useHasWriteAccess: an app token's caller is 'owner',
 * which that answers true for every drive.
 */
export const useHasConnectorDrive = (): boolean => {
    const { data } = useSecurityContext().fetch;
    return !!data && holdsDriveGrant(data, JOURNAL_CONNECTOR_DRIVE);
};

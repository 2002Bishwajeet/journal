import { drivesEqual } from '@homebase-id/js-lib/helpers';
import { JOURNAL_CONNECTOR_DRIVE } from '@/lib/homebase/config';
import { useSecurityContext } from './useSecurityContext';

/**
 * The app holds the connector drive (#1543), granted once the owner allows it in Settings → Agent
 * access. Read from the drive grants, not useHasWriteAccess: an app token's caller is 'owner',
 * which that answers true for every drive.
 */
export const useHasConnectorDrive = (): boolean => {
    const { data } = useSecurityContext().fetch;
    return !!data?.permissionContext.permissionGroups.some((group) =>
        group.driveGrants.some((grant) => drivesEqual(grant.permissionedDrive.drive, JOURNAL_CONNECTOR_DRIVE))
    );
};

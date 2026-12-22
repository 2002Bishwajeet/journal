import { useEffect } from 'react';
import { useCanEditAnswer } from '@/hooks/useCanEdit';
import { importSharesWhileMounted } from '@/lib/native/shareExtension';

/**
 * iOS app, signed in: imports what was shared to Journal from other apps (#1018). While the
 * device is read-only (#1176) the shares stay in the App Group.
 */
export function useShareExtension(): void {
    const canEdit = useCanEditAnswer() === true;
    useEffect(() => (canEdit ? importSharesWhileMounted() : undefined), [canEdit]);
}

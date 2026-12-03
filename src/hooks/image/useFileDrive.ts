import { useQuery } from '@tanstack/react-query';
import type { TargetDrive } from '@homebase-id/js-lib/core';
import { JOURNAL_DRIVE } from '@/lib/homebase/config';
import { fileDrive } from '@/lib/homebase/noteDrive';
import { isZkEnabled } from '@/lib/homebase/zk';

/**
 * The drive to read a note file's images from (#1540): undefined while it is looked up. Without
 * private notes it is always the journal drive.
 */
export function useFileDrive(fileId: string | undefined): TargetDrive | undefined {
    const zk = isZkEnabled();
    const { data } = useQuery({
        queryKey: ['fileDrive', fileId],
        queryFn: () => fileDrive(fileId!),
        enabled: zk && !!fileId,
        // A file never changes drives
        staleTime: Infinity,
    });
    return zk ? data : JOURNAL_DRIVE;
}

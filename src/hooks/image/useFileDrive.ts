import { useQuery } from '@tanstack/react-query';
import type { TargetDrive } from '@homebase-id/js-lib/core';
import { JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE } from '@/lib/homebase/config';
import { isZkFile } from '@/lib/db';
import { isZkEnabled } from '@/lib/homebase/zk';

/**
 * The drive to read a note file's images from (#1540): undefined while it is looked up. Without
 * private notes it is always the journal drive.
 */
export function useFileDrive(fileId: string | undefined): TargetDrive | undefined {
    const zk = isZkEnabled();
    const { data, isPending } = useQuery({
        queryKey: ['fileDrive', fileId],
        queryFn: () => isZkFile(fileId!),
        enabled: zk && !!fileId,
        // A file never changes drives
        staleTime: Infinity,
        // No record names it yet (a pull writes the note before its record): look again for a minute
        refetchInterval: (query) => (query.state.data === null && query.state.dataUpdateCount < 30 ? 2000 : false),
    });
    if (!zk) return JOURNAL_DRIVE;
    return isPending ? undefined : data ? JOURNAL_PRIVATE_DRIVE : JOURNAL_DRIVE;
}

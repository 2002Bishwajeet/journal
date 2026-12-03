import { useQuery } from '@tanstack/react-query';
import { getFileHeader, type TargetDrive } from '@homebase-id/js-lib/core';
import { useDotYouClientContext } from '@/components/auth';
import { payloadPreviews, type PayloadPreview } from '@/lib/images/imageSize';

/**
 * The tiny thumbnail, size and thumbnail sizes of every image payload on a note file (#1387),
 * by payload key, from one read of the file's header: the note's images are payloads on the
 * note's own file, so they need no request each. Undefined while loading, offline, or for a
 * file not on this drive (a note shared with you passes no `fileId`). `drive` is the file's (#1540).
 */
export function useNoteImagePreviews(fileId: string | undefined, drive: TargetDrive | undefined): Record<string, PayloadPreview> | undefined {
    const dotYouClient = useDotYouClientContext();
    return useQuery({
        queryKey: ['noteImagePreviews', dotYouClient.getHostIdentity(), fileId],
        queryFn: async () => {
            const header = await getFileHeader(dotYouClient, drive!, fileId!, { decrypt: true });
            return payloadPreviews(header?.fileMetadata.payloads);
        },
        enabled: !!fileId && !!drive,
        staleTime: 5 * 60 * 1000,
        retry: false,
    }).data;
}

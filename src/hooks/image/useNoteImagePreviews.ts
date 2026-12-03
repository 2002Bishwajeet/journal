import { useQuery } from '@tanstack/react-query';
import { getFileHeader, type DotYouClient, type TargetDrive } from '@homebase-id/js-lib/core';
import { useDotYouClientContext } from '@/components/auth';
import { payloadPreviews, type PayloadPreview } from '@/lib/images/imageSize';

/** One read of a note file's header, shared by its images' previews and reads. */
const noteFileHeader = (dotYouClient: DotYouClient, fileId: string | undefined, drive: TargetDrive | undefined) => ({
    queryKey: ['noteFileHeader', dotYouClient.getHostIdentity(), fileId],
    queryFn: () => getFileHeader(dotYouClient, drive!, fileId!, { decrypt: true }),
    enabled: !!fileId && !!drive,
    staleTime: 5 * 60 * 1000,
    retry: false,
});

/**
 * The tiny thumbnail, size and thumbnail sizes of every image payload on a note file (#1387),
 * by payload key, from one read of the file's header: the note's images are payloads on the
 * note's own file, so they need no request each. Undefined while loading, offline, or for a
 * file not on this drive (a note shared with you passes no `fileId`). `drive` is the file's (#1540).
 */
export function useNoteImagePreviews(fileId: string | undefined, drive: TargetDrive | undefined): Record<string, PayloadPreview> | undefined {
    const dotYouClient = useDotYouClientContext();
    return useQuery({
        ...noteFileHeader(dotYouClient, fileId, drive),
        select: (header) => payloadPreviews(header?.fileMetadata.payloads),
    }).data;
}

/**
 * The header a note file's image reads pass on (#1540): on the zero-knowledge drive a read
 * gets no key header with its bytes, so without it each read GETs the header first. `fileId`
 * is undefined for a file that needs none; `isLoading` holds the reads until it is here.
 */
export function useNoteFileHeader(dotYouClient: DotYouClient, fileId: string | undefined, drive: TargetDrive | undefined) {
    const { data, isLoading } = useQuery(noteFileHeader(dotYouClient, fileId, drive));
    return { header: data ?? undefined, isLoading };
}

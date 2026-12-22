import { savePendingImageUpload } from '@/lib/db/queries';
import { getNewId } from '@/lib/utils';

// FileHandler's paste/drop limit
export const MAX_IMAGE_BYTES = 20 * 1024 * 1024;

/** Queues an ingested image as a pending upload of the note, as paste does. `src` is a blob: URL. */
export async function queuePendingImage(file: File, docId: string): Promise<{ src: string; pendingId: string }> {
    const pendingId = getNewId();
    await savePendingImageUpload({
        id: pendingId,
        noteDocId: docId,
        blobData: new Uint8Array(await file.arrayBuffer()),
        contentType: file.type,
        status: 'pending',
        retryCount: 0,
        createdAt: new Date().toISOString(),
    });
    return { src: URL.createObjectURL(file), pendingId };
}

import { toast } from 'sonner';
import { deleteDocumentUpdates, deletePendingImageUpload, getPendingImageUploads, getSyncRecord } from '@/lib/db/queries';
import { MAIN_FOLDER_ID } from '@/lib/homebase';
import { prepareImageForUpload } from '@/lib/images/imageIngest';
import { MAX_IMAGE_BYTES } from '@/lib/images/pendingImages';
import { hasNativePlugin, invokeNative, nativePlatform } from '@/lib/native';
import { createNoteWithImagesInDb } from '@/lib/notes/createNote';
import { sharedNote } from '@/lib/sharedNote';
import { base64ToUint8Array } from '@/lib/utils';

// iOS Share Extension (#1018). The extension (native/apple/ShareExtension) writes each share to
// the App Group; the premium plugin lists them, reads their images and deletes them.
const PLUGIN = 'journal-shares';

/** One share the extension saved, as `shares_pending` returns it, oldest first. */
export interface PendingShare {
    /** A UUID: also the id of the note it becomes, so a share never makes two notes. */
    id: string;
    title?: string;
    text?: string;
    url?: string;
    images: { name: string; type: string }[];
}

/** True in the iOS app with the premium plugin; false on the web and in the public build. */
export function hasShareExtension(): boolean {
    return nativePlatform() === 'ios' && hasNativePlugin(PLUGIN);
}

/** The share's images, ready to upload. One that can't be read as an image or is too large is left out. */
async function shareImages(share: PendingShare): Promise<File[]> {
    const files: File[] = [];
    for (const { name, type } of share.images) {
        const image = await invokeNative<{ data: string }>(PLUGIN, 'shares_image', { name });
        const file = new File([new Uint8Array(base64ToUint8Array(image!.data))], name, { type });
        const ready = await prepareImageForUpload(file).catch(() => null);
        if (ready && ready.size <= MAX_IMAGE_BYTES) files.push(ready);
    }
    return files;
}

async function saveShare(share: PendingShare): Promise<void> {
    // The sync record is a note's last write: with it, only the delete was lost.
    if (await getSyncRecord(share.id)) return;
    const images = await shareImages(share);
    // iOS can kill the app halfway through a save: drop what that one wrote.
    await deleteDocumentUpdates(share.id);
    for (const upload of await getPendingImageUploads(share.id)) await deletePendingImageUpload(upload.id);
    await createNoteWithImagesInDb({ docId: share.id, ...sharedNote(share), folderId: MAIN_FOLDER_ID, images });
    if (images.length < share.images.length) toast.error('A shared image could not be added to its note');
}

/** Makes a note of each pending share and deletes the share. One that fails stays for the next time. */
export async function importPendingShares(): Promise<void> {
    const shares = (await invokeNative<PendingShare[]>(PLUGIN, 'shares_pending')) ?? [];
    for (const share of shares) {
        try {
            await saveShare(share);
            await invokeNative(PLUGIN, 'shares_delete', { id: share.id });
        } catch (err) {
            console.error(`[shareExtension] Failed to import share ${share.id}:`, err);
        }
    }
}

// One import at a time, also across a remount.
let running = Promise.resolve();

/**
 * Imports the pending shares now and on each return to the app. Returns a function that
 * stops it. Does nothing outside the iOS app.
 */
export function importSharesWhileMounted(): () => void {
    if (!hasShareExtension()) return () => {};
    const drain = () => {
        if (document.visibilityState !== 'visible') return;
        running = running
            .then(importPendingShares)
            .catch((err: unknown) => console.error('[shareExtension] Import failed:', err));
    };
    drain();
    document.addEventListener('visibilitychange', drain);
    return () => document.removeEventListener('visibilitychange', drain);
}

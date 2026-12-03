import {
    getPayloadBytes,
    getThumbBytes,
    type DotYouClient,
    type ImageSize,
    type PayloadFileHeader,
    type TargetDrive,
} from '@homebase-id/js-lib/core';
import { uint8ArrayToBase64 } from '@homebase-id/js-lib/helpers';
import type { ThumbnailMeta } from '@homebase-id/js-lib/media';

const area = (s: ImageSize) => s.pixelWidth * s.pixelHeight;

/**
 * An image payload (or its thumbnail of `size`, when it has one) as a URL, read with the file's
 * header: on the zero-knowledge drive that saves a header GET per read (#1540). '' when missing.
 */
export async function imageUrlWithHeader(
    client: DotYouClient,
    drive: TargetDrive,
    fileId: string,
    key: string,
    header: PayloadFileHeader,
    size?: ImageSize,
    preferObjectUrl?: boolean,
): Promise<string> {
    const lastModified = header.fileMetadata.payloads?.find((p) => p.key === key)?.lastModified;
    const data =
        (size && (await getThumbBytes(client, drive, fileId, key, size.pixelWidth, size.pixelHeight, { header, lastModified }))) ||
        (await getPayloadBytes(client, drive, fileId, key, { header, lastModified }));
    if (!data) return '';
    return preferObjectUrl
        ? URL.createObjectURL(new Blob([new Uint8Array(data.bytes)], { type: data.contentType }))
        : `data:${data.contentType};base64,${uint8ArrayToBase64(data.bytes)}`;
}

/**
 * The image's smallest real thumbnail as its blurred preview: a file on the zero-knowledge drive
 * has no embedded one, as the server would keep it in plaintext (#1540).
 */
export async function thumbnailMetaWithHeader(
    client: DotYouClient,
    drive: TargetDrive,
    fileId: string,
    key: string,
    header: PayloadFileHeader,
): Promise<ThumbnailMeta | undefined> {
    const sizes = header.fileMetadata.payloads?.find((p) => p.key === key)?.thumbnails ?? [];
    if (!sizes.length) return undefined;
    const smallest = sizes.reduce((a, b) => (area(b) < area(a) ? b : a));
    const largest = sizes.reduce((a, b) => (area(b) > area(a) ? b : a));
    const url = await imageUrlWithHeader(client, drive, fileId, key, header, smallest);
    return url ? { naturalSize: { width: largest.pixelWidth, height: largest.pixelHeight }, sizes, url } : undefined;
}

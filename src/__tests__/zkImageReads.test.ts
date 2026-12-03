/**
 * #1540: an image on the zero-knowledge drive has no embedded preview, so its real smallest
 * thumbnail is fetched instead, and every read passes the file's header so none GETs it again.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { DotYouClient, PayloadFileHeader } from '@homebase-id/js-lib/core';

const { mockThumb, mockPayload } = vi.hoisted(() => ({ mockThumb: vi.fn(), mockPayload: vi.fn() }));
vi.mock('@homebase-id/js-lib/core', async (importOriginal) => ({
    ...(await importOriginal<object>()),
    getThumbBytes: mockThumb,
    getPayloadBytes: mockPayload,
}));

import { imageUrlWithHeader, thumbnailMetaWithHeader } from '@/lib/images/readWithHeader';
import { JOURNAL_PRIVATE_DRIVE } from '@/lib/homebase/config';

const client = {} as DotYouClient;
const header = {
    sharedSecretEncryptedKeyHeader: undefined,
    fileMetadata: {
        payloads: [{
            key: 'jrnl_img0',
            lastModified: 42,
            thumbnails: [
                { pixelWidth: 600, pixelHeight: 400, contentType: 'image/webp' },
                { pixelWidth: 300, pixelHeight: 200, contentType: 'image/webp' },
                { pixelWidth: 1600, pixelHeight: 1000, contentType: 'image/webp' },
            ],
        }],
    },
} as unknown as PayloadFileHeader;
const bytes = { bytes: new Uint8Array([1, 2, 3]), contentType: 'image/webp' };

beforeEach(() => {
    vi.clearAllMocks();
    mockThumb.mockResolvedValue(bytes);
    mockPayload.mockResolvedValue(bytes);
});

describe('images on the zero-knowledge drive', () => {
    it('fetch the smallest real thumbnail as the preview, with the header', async () => {
        const meta = await thumbnailMetaWithHeader(client, JOURNAL_PRIVATE_DRIVE, 'f1', 'jrnl_img0', header);

        expect(mockThumb).toHaveBeenCalledWith(client, JOURNAL_PRIVATE_DRIVE, 'f1', 'jrnl_img0', 300, 200, { header, lastModified: 42 });
        expect(meta).toMatchObject({ naturalSize: { width: 1600, height: 1000 }, url: 'data:image/webp;base64,AQID' });
        expect(meta?.sizes).toHaveLength(3);
    });

    it('have no preview without thumbnails', async () => {
        expect(await thumbnailMetaWithHeader(client, JOURNAL_PRIVATE_DRIVE, 'f1', 'jrnl_img1', header)).toBeUndefined();
        expect(mockThumb).not.toHaveBeenCalled();
    });

    it('read the full image with the header when no thumbnail of the size is there', async () => {
        mockThumb.mockResolvedValue(null);

        const url = await imageUrlWithHeader(client, JOURNAL_PRIVATE_DRIVE, 'f1', 'jrnl_img0', header, { pixelWidth: 900, pixelHeight: 600 });

        expect(mockPayload).toHaveBeenCalledWith(client, JOURNAL_PRIVATE_DRIVE, 'f1', 'jrnl_img0', { header, lastModified: 42 });
        expect(url).toBe('data:image/webp;base64,AQID');
    });
});

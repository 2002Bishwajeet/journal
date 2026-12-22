import {
    uploadFile,
    patchFile,
    deleteFile,
    getFileHeader,
    getContentFromHeaderOrPayload,
    SecurityGroupType,
    type DotYouClient,
    type HomebaseFile,
    type UploadFileMetadata,
} from '@homebase-id/js-lib/core';
import { getRandom16ByteArray } from '@homebase-id/js-lib/helpers';
import { JOURNAL_DRIVE, SAVED_SEARCH_FILE_TYPE, SAVED_SEARCH_DATA_TYPE } from './config';
import type { SavedSearch } from '@/types';

/** What a saved search's file holds; its id is the file's uniqueId. */
export type SavedSearchContent = Omit<SavedSearch, 'id'> & {
    /** When it was last changed (ms): the newer change wins. */
    modified: number;
};

const uploadMetadata = (id: string, content: SavedSearchContent): UploadFileMetadata => ({
    allowDistribution: false,
    appData: {
        uniqueId: id,
        fileType: SAVED_SEARCH_FILE_TYPE,
        dataType: SAVED_SEARCH_DATA_TYPE,
        content: JSON.stringify(content),
    },
    isEncrypted: true,
    accessControlList: { requiredSecurityGroup: SecurityGroupType.Owner },
});

/** Saved searches (#1645) on JOURNAL_DRIVE: one encrypted, owner-only file each. */
export class SavedSearchesDriveProvider {
    #dotYouClient: DotYouClient;

    constructor(dotYouClient: DotYouClient) {
        this.#dotYouClient = dotYouClient;
    }

    readContent(file: HomebaseFile<string>): Promise<SavedSearchContent | null> {
        return getContentFromHeaderOrPayload<SavedSearchContent>(this.#dotYouClient, JOURNAL_DRIVE, file, true);
    }

    async create(id: string, content: SavedSearchContent): Promise<{ fileId: string; versionTag: string }> {
        const result = await uploadFile(
            this.#dotYouClient,
            { transferIv: getRandom16ByteArray(), storageOptions: { drive: JOURNAL_DRIVE } },
            uploadMetadata(id, content),
            [],
            [],
            true
        );
        if (!result) throw new Error('Failed to create saved search');
        return { fileId: result.file.fileId, versionTag: result.newVersionTag };
    }

    /** Throws when the file changed since `versionTag`. */
    async update(id: string, fileId: string, versionTag: string, content: SavedSearchContent): Promise<{ fileId: string; versionTag: string }> {
        const existing = await getFileHeader<string>(this.#dotYouClient, JOURNAL_DRIVE, fileId, { decrypt: false });
        if (!existing) throw new Error('Failed to update saved search: not found');

        const result = await patchFile(
            this.#dotYouClient,
            existing.sharedSecretEncryptedKeyHeader,
            { locale: 'local', file: { fileId, targetDrive: JOURNAL_DRIVE }, versionTag },
            { ...uploadMetadata(id, content), versionTag },
            []
        );
        if (!result) throw new Error('Failed to update saved search');
        return { fileId, versionTag: result.newVersionTag };
    }

    async delete(fileId: string): Promise<void> {
        await deleteFile(this.#dotYouClient, JOURNAL_DRIVE, fileId);
    }
}

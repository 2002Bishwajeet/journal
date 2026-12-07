import {
    uploadFile,
    queryBatch,
    deleteFile,
    getFileHeaderByUniqueId,
    getPayloadBytes,
    getContentFromHeaderOrPayload,
    SecurityGroupType,
    type DotYouClient,
    type UploadFileMetadata,
} from '@homebase-id/js-lib/core';
import { getRandom16ByteArray } from '@homebase-id/js-lib/helpers';
import {
    JOURNAL_CONNECTOR_DRIVE,
    CONNECTOR_INDEX_FILE_TYPE,
    CONNECTOR_INDEX_DATA_TYPE,
    CONNECTOR_INDEX_UNIQUE_ID,
    PAYLOAD_KEY_CONNECTOR_INDEX,
    AGENT_REQUEST_FILE_TYPE,
    AGENT_REQUEST_DATA_TYPE,
} from './config';
import { EMPTY_INDEX, parseIndex, parseRequest, type AgentRequest, type ConnectorIndex } from '@/lib/agent/connector';
import { getNewId } from '@/lib/utils';

export interface StoredRequest {
    fileId: string;
    request: AgentRequest;
}

const OWNER_ONLY = { requiredSecurityGroup: SecurityGroupType.Owner };

/**
 * The connector drive's own files (#1543): the app's index of what agents may use (fixed uniqueId,
 * JSON payload, like the grants file) and the requests agents leave (JSON header content). The
 * notes on it are agents' copies, read and written with a NotesDriveProvider on this drive.
 */
export class ConnectorDriveProvider {
    #client: DotYouClient;

    constructor(client: DotYouClient) {
        this.#client = client;
    }

    /** No index yet: EMPTY_INDEX with no fileId/versionTag. */
    async loadIndex(): Promise<{ index: ConnectorIndex; fileId?: string; versionTag?: string }> {
        const header = await getFileHeaderByUniqueId<string>(this.#client, JOURNAL_CONNECTOR_DRIVE, CONNECTOR_INDEX_UNIQUE_ID);
        if (!header) return { index: EMPTY_INDEX };
        const { lastModified } = header.fileMetadata.payloads?.find((p) => p.key === PAYLOAD_KEY_CONNECTOR_INDEX) ?? {};
        const payload = await getPayloadBytes(this.#client, JOURNAL_CONNECTOR_DRIVE, header.fileId, PAYLOAD_KEY_CONNECTOR_INDEX, {
            decrypt: true,
            lastModified,
        });
        const index = payload ? parseIndex(JSON.parse(new TextDecoder().decode(payload.bytes))) : EMPTY_INDEX;
        return { index, fileId: header.fileId, versionTag: header.fileMetadata.versionTag };
    }

    /** Writes the index over the file at `versionTag`; throws on a version conflict (another device wrote it first). */
    async saveIndex(index: ConnectorIndex, fileId?: string, versionTag?: string): Promise<void> {
        const metadata: UploadFileMetadata = {
            versionTag,
            allowDistribution: false,
            appData: { uniqueId: CONNECTOR_INDEX_UNIQUE_ID, fileType: CONNECTOR_INDEX_FILE_TYPE, dataType: CONNECTOR_INDEX_DATA_TYPE, content: '{}' },
            isEncrypted: true,
            accessControlList: OWNER_ONLY,
        };
        const payload = { key: PAYLOAD_KEY_CONNECTOR_INDEX, payload: new Blob([JSON.stringify(index)], { type: 'application/json' }), iv: getRandom16ByteArray() };
        const result = await uploadFile(
            this.#client,
            { transferIv: getRandom16ByteArray(), storageOptions: { drive: JOURNAL_CONNECTOR_DRIVE, overwriteFileId: fileId } },
            metadata,
            [payload],
            [],
            true,
            () => {
                throw new Error('CONNECTOR_INDEX_CONFLICT');
            }
        );
        if (!result) throw new Error('Failed to save the connector index');
    }

    async listRequests(): Promise<StoredRequest[]> {
        const response = await queryBatch(
            this.#client,
            { targetDrive: JOURNAL_CONNECTOR_DRIVE, fileType: [AGENT_REQUEST_FILE_TYPE] },
            { maxRecords: 200, includeMetadataHeader: true }
        );
        const stored = await Promise.all(
            response.searchResults.map(async (file) => {
                const request = parseRequest(await getContentFromHeaderOrPayload<unknown>(this.#client, JOURNAL_CONNECTOR_DRIVE, file, true));
                return request ? { fileId: file.fileId, request } : null;
            })
        );
        return stored.filter((s) => s !== null);
    }

    /** A new request, or with `fileId` a request written over that one. */
    async saveRequest(request: AgentRequest, fileId?: string): Promise<void> {
        const metadata: UploadFileMetadata = {
            allowDistribution: false,
            appData: {
                uniqueId: fileId ? undefined : getNewId(),
                fileType: AGENT_REQUEST_FILE_TYPE,
                dataType: AGENT_REQUEST_DATA_TYPE,
                ...(request.kind === 'share' && { groupId: request.noteId }),
                content: JSON.stringify(request),
            },
            isEncrypted: true,
            accessControlList: OWNER_ONLY,
        };
        const result = await uploadFile(
            this.#client,
            { transferIv: getRandom16ByteArray(), storageOptions: { drive: JOURNAL_CONNECTOR_DRIVE, overwriteFileId: fileId } },
            metadata,
            [],
            [],
            true
        );
        if (!result) throw new Error('Failed to save the request');
    }

    async deleteRequest(fileId: string): Promise<void> {
        await deleteFile(this.#client, JOURNAL_CONNECTOR_DRIVE, fileId);
    }
}

import {
    uploadFile,
    queryBatch,
    deleteFile,
    getFileHeaderByUniqueId,
    getPayloadBytes,
    getContentFromHeaderOrPayload,
    SecurityGroupType,
    type DotYouClient,
    type TargetDrive,
    type UploadFileMetadata,
} from '@homebase-id/js-lib/core';
import { getRandom16ByteArray } from '@homebase-id/js-lib/helpers';
import {
    JOURNAL_DRIVE,
    JOURNAL_CONNECTOR_DRIVE,
    CONNECTOR_STATE_FILE_TYPE,
    CONNECTOR_STATE_DATA_TYPE,
    CONNECTOR_STATE_UNIQUE_ID,
    CONNECTOR_INDEX_FILE_TYPE,
    CONNECTOR_INDEX_DATA_TYPE,
    CONNECTOR_INDEX_UNIQUE_ID,
    PAYLOAD_KEY_CONNECTOR_INDEX,
    CONNECTOR_READ_LOG_FILE_TYPE,
    CONNECTOR_READ_LOG_DATA_TYPE,
    CONNECTOR_READ_LOG_UNIQUE_ID,
    AGENT_REQUEST_FILE_TYPE,
    AGENT_REQUEST_DATA_TYPES,
} from './config';
import {
    EMPTY_INDEX,
    EMPTY_READ_LOG,
    EMPTY_STATE,
    appendReads,
    parseIndex,
    parseReadLog,
    parseRequest,
    parseState,
    type AgentRequest,
    type ConnectorIndex,
    type MirrorState,
    type ReadLog,
} from '@/lib/agent/connector';
import { getNewId } from '@/lib/utils';

export interface StoredRequest<K extends AgentRequest['kind'] = AgentRequest['kind']> {
    fileId: string;
    /** When the server made the file, in ms since the epoch (not the agent's own `at`). */
    created: number;
    request: Extract<AgentRequest, { kind: K }>;
}

const OWNER_ONLY = { requiredSecurityGroup: SecurityGroupType.Owner };

/** The most request files one listing reads, oldest first: an agent that floods the drive can't make a pass unbounded. */
export const MAX_REQUESTS_LISTED = 200;
const REQUEST_PAGE = 100;

interface JsonFile {
    drive: TargetDrive;
    uniqueId: string;
    fileType: number;
    dataType: number;
    key: string;
}

const INDEX_FILE: JsonFile = {
    drive: JOURNAL_CONNECTOR_DRIVE,
    uniqueId: CONNECTOR_INDEX_UNIQUE_ID,
    fileType: CONNECTOR_INDEX_FILE_TYPE,
    dataType: CONNECTOR_INDEX_DATA_TYPE,
    key: PAYLOAD_KEY_CONNECTOR_INDEX,
};
const READ_LOG_FILE: JsonFile = {
    drive: JOURNAL_CONNECTOR_DRIVE,
    uniqueId: CONNECTOR_READ_LOG_UNIQUE_ID,
    fileType: CONNECTOR_READ_LOG_FILE_TYPE,
    dataType: CONNECTOR_READ_LOG_DATA_TYPE,
    key: PAYLOAD_KEY_CONNECTOR_INDEX,
};
// On the journal drive, encrypted: an MCP has no grant there, and can't decrypt it even through anonymous read
const STATE_FILE: JsonFile = {
    drive: JOURNAL_DRIVE,
    uniqueId: CONNECTOR_STATE_UNIQUE_ID,
    fileType: CONNECTOR_STATE_FILE_TYPE,
    dataType: CONNECTOR_STATE_DATA_TYPE,
    key: PAYLOAD_KEY_CONNECTOR_INDEX,
};

/**
 * The connector drive's own files (#1543): the index of what agents may use (fixed uniqueId, JSON
 * payload, like the grants file) and the requests agents leave (JSON header content), and the
 * app's own MirrorState on the journal drive. The notes on the connector drive are agents'
 * copies, read and written with a NotesDriveProvider on that drive.
 */
export class ConnectorDriveProvider {
    #client: DotYouClient;

    constructor(client: DotYouClient) {
        this.#client = client;
    }

    async #load(file: JsonFile): Promise<{ json: unknown; fileId?: string; versionTag?: string }> {
        const header = await getFileHeaderByUniqueId<string>(this.#client, file.drive, file.uniqueId);
        if (!header) return { json: null };
        const { lastModified } = header.fileMetadata.payloads?.find((p) => p.key === file.key) ?? {};
        const payload = await getPayloadBytes(this.#client, file.drive, header.fileId, file.key, { decrypt: true, lastModified });
        const json: unknown = payload ? JSON.parse(new TextDecoder().decode(payload.bytes)) : null;
        return { json, fileId: header.fileId, versionTag: header.fileMetadata.versionTag };
    }

    /** Writes `value` over the file at `versionTag`; throws on a version conflict (another device wrote it first). */
    async #save(file: JsonFile, value: unknown, fileId?: string, versionTag?: string): Promise<void> {
        const metadata: UploadFileMetadata = {
            versionTag,
            allowDistribution: false,
            appData: { uniqueId: file.uniqueId, fileType: file.fileType, dataType: file.dataType, content: '{}' },
            isEncrypted: true,
            accessControlList: OWNER_ONLY,
        };
        const payload = { key: file.key, payload: new Blob([JSON.stringify(value)], { type: 'application/json' }), iv: getRandom16ByteArray() };
        const result = await uploadFile(
            this.#client,
            { transferIv: getRandom16ByteArray(), storageOptions: { drive: file.drive, overwriteFileId: fileId } },
            metadata,
            [payload],
            [],
            true,
            () => {
                throw new Error('CONNECTOR_INDEX_CONFLICT');
            }
        );
        if (!result) throw new Error(`Failed to save connector file ${file.uniqueId}`);
    }

    /** No index yet: EMPTY_INDEX with no fileId/versionTag. */
    async loadIndex(): Promise<{ index: ConnectorIndex; fileId?: string; versionTag?: string }> {
        const { json, ...file } = await this.#load(INDEX_FILE);
        return { index: json ? parseIndex(json) : EMPTY_INDEX, ...file };
    }

    saveIndex(index: ConnectorIndex, fileId?: string, versionTag?: string): Promise<void> {
        return this.#save(INDEX_FILE, index, fileId, versionTag);
    }

    /** No log yet: EMPTY_READ_LOG. */
    async loadReadLog(): Promise<ReadLog> {
        const { json } = await this.#load(READ_LOG_FILE);
        return json ? parseReadLog(json) : EMPTY_READ_LOG;
    }

    /** The MCP's record that it read `noteIds` at `at`. Best effort: a read racing another's write is skipped. */
    async recordReads(noteIds: readonly string[], at = Date.now()): Promise<void> {
        const { json, ...file } = await this.#load(READ_LOG_FILE);
        await this.#save(READ_LOG_FILE, appendReads(json ? parseReadLog(json) : EMPTY_READ_LOG, noteIds, at), file.fileId, file.versionTag);
    }

    /** The app's own record of the copies; no file yet: EMPTY_STATE. */
    async loadState(): Promise<{ state: MirrorState; fileId?: string; versionTag?: string }> {
        const { json, ...file } = await this.#load(STATE_FILE);
        return { state: json ? parseState(json) : EMPTY_STATE, ...file };
    }

    saveState(state: MirrorState, fileId?: string, versionTag?: string): Promise<void> {
        return this.#save(STATE_FILE, state, fileId, versionTag);
    }

    /**
     * Up to MAX_REQUESTS_LISTED request files of `kind`, oldest first, each read from its header
     * (never a fetch per file), and the files there that aren't requests of that kind, for the app
     * to delete. Each kind is listed on its own, so a flood of one never hides the other.
     */
    async listRequests<K extends AgentRequest['kind']>(kind: K): Promise<{ requests: StoredRequest<K>[]; invalid: string[] }> {
        const requests: StoredRequest<K>[] = [];
        const invalid: string[] = [];
        let cursorState: string | undefined;
        for (let listed = 0; listed < MAX_REQUESTS_LISTED; listed += REQUEST_PAGE) {
            const page = await queryBatch(
                this.#client,
                { targetDrive: JOURNAL_CONNECTOR_DRIVE, fileType: [AGENT_REQUEST_FILE_TYPE], dataType: [AGENT_REQUEST_DATA_TYPES[kind]] },
                { maxRecords: REQUEST_PAGE, includeMetadataHeader: true, cursorState, sorting: 'createdDate', ordering: 'oldestFirst' }
            );
            for (const file of page.searchResults) {
                const content = file.fileMetadata.appData.content
                    ? await getContentFromHeaderOrPayload<unknown>(this.#client, JOURNAL_CONNECTOR_DRIVE, file, true).catch(() => null)
                    : null;
                const request = parseRequest(content);
                if (request?.kind === kind) requests.push({ fileId: file.fileId, created: file.fileMetadata.created, request: request as Extract<AgentRequest, { kind: K }> });
                else invalid.push(file.fileId);
            }
            if (page.searchResults.length < REQUEST_PAGE || !page.cursorState || page.cursorState === cursorState) break;
            cursorState = page.cursorState;
        }
        return { requests, invalid };
    }
    async saveRequest(request: AgentRequest): Promise<void> {
        const metadata: UploadFileMetadata = {
            allowDistribution: false,
            appData: {
                uniqueId: getNewId(),
                fileType: AGENT_REQUEST_FILE_TYPE,
                dataType: AGENT_REQUEST_DATA_TYPES[request.kind],
                ...(request.kind === 'share' && { groupId: request.noteId }),
                content: JSON.stringify(request),
            },
            isEncrypted: true,
            accessControlList: OWNER_ONLY,
        };
        const result = await uploadFile(
            this.#client,
            { transferIv: getRandom16ByteArray(), storageOptions: { drive: JOURNAL_CONNECTOR_DRIVE } },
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

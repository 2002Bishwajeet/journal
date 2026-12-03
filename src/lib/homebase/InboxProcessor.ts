import {
    queryBatch,
    type DotYouClient,
    type HomebaseFile,
    type DeletedHomebaseFile,
    type QueryBatchResponse,
    type TargetDrive,
} from '@homebase-id/js-lib/core';
import { getQueryBatchCursorFromTime } from '@homebase-id/js-lib/helpers';
import {
    JOURNAL_DRIVE,
    JOURNAL_PRIVATE_DRIVE,
    JOURNAL_FILE_TYPE,
    FOLDER_FILE_TYPE,
    COLLABORATION_INVITE_FILE_TYPE,
} from './config';
import { processInbox } from '@homebase-id/js-lib/peer';
import { isZkEnabled } from './zk';

const BATCH_SIZE = 500;
const BUFFER_MS = 15 * 60 * 1000; // 15 minutes buffer to handle clock skew

type ProcessInboxResponse = {
    totalItems: number;
    poppedCount: number;
    oldestItemTimestamp: number;
};

export interface InboxProcessResult {
    folders: (HomebaseFile<string> | DeletedHomebaseFile)[];
    notes: (HomebaseFile<string> | DeletedHomebaseFile)[];
    /** Notes on the zero-knowledge drive (#1540), once the identity opted in to private notes. */
    zkNotes: (HomebaseFile<string> | DeletedHomebaseFile)[];
    invitations: (HomebaseFile<string> | DeletedHomebaseFile)[];
    processedresult: ProcessInboxResponse;
}

/**
 * InboxProcessor fetches all changes from Homebase since the last sync time.
 * Uses queryBatch with cursor-based pagination to efficiently fetch updates.
 * Pattern inspired by community inbox processor.
 */
export class InboxProcessor {
    #dotYouClient: DotYouClient;

    constructor(dotYouClient: DotYouClient) {
        this.#dotYouClient = dotYouClient;
    }

    /**
     * Process changes since last sync time.
     * @param lastSyncTime - Unix timestamp of last successful sync (ms)
     * @param lastZkSyncTime - The same for the zero-knowledge drive (#1540): none pulls it all
     * @returns All folder and note changes (including deletions)
     */
    async processChanges(lastSyncTime?: number, lastZkSyncTime?: number): Promise<InboxProcessResult> {
        // Add buffer to account for clock skew and ensure we don't miss changes
        const sinceTime = lastSyncTime ? lastSyncTime - BUFFER_MS : undefined;

        const processedresult = await processInbox(this.#dotYouClient, JOURNAL_DRIVE, BATCH_SIZE);


        // process both at the same time. not much changes while we are offline.
        const [results, zkNotes] = await Promise.all([
            this.findChangesSince(
                [FOLDER_FILE_TYPE, JOURNAL_FILE_TYPE, COLLABORATION_INVITE_FILE_TYPE],
                sinceTime,
            ),
            isZkEnabled()
                ? this.findChangesSince([JOURNAL_FILE_TYPE], lastZkSyncTime ? lastZkSyncTime - BUFFER_MS : undefined, JOURNAL_PRIVATE_DRIVE) as Promise<(HomebaseFile<string> | DeletedHomebaseFile)[]>
                : [],
        ]);

        // Process and separate folder and note changes
        const folders: (HomebaseFile<string> | DeletedHomebaseFile)[] = [];
        const notes: (HomebaseFile<string> | DeletedHomebaseFile)[] = [];
        const invitations: (HomebaseFile<string> | DeletedHomebaseFile)[] = [];
        const yieldEvery = 500;

        for (let index = 0; index < results.length; index += 1) {
            const item = results[index];
            const fileType = item.fileMetadata.appData.fileType;

            if (fileType === FOLDER_FILE_TYPE) {
                folders.push(item as HomebaseFile<string> | DeletedHomebaseFile);
            } else if (fileType === JOURNAL_FILE_TYPE) {
                notes.push(item as HomebaseFile<string> | DeletedHomebaseFile);
            } else if (fileType === COLLABORATION_INVITE_FILE_TYPE) {
                invitations.push(item as HomebaseFile<string> | DeletedHomebaseFile);
            }

            if (index % yieldEvery === 0) {
                await this.yieldToMainThread();
            }
        }

        return {
            folders,
            notes,
            zkNotes,
            invitations,
            processedresult,
        };
    }

    /**
     * Find all files changed since a timestamp.
     * Uses queryBatch with cursor-based pagination to fetch ALL changes.
     */
    async findChangesSince(
        fileTypes: number[],
        timestamp?: number,
        targetDrive: TargetDrive = JOURNAL_DRIVE,
    ): Promise<(HomebaseFile | DeletedHomebaseFile)[]> {
        // Generate initial cursor from timestamp range
        // For initial sync (timestamp = 0), we use 1ms (epoch start) to ensure
        // ALL files are fetched from the beginning of time
        let cursor: string | undefined = getQueryBatchCursorFromTime(
            new Date().getTime(),
            timestamp
        );

        const allResults: (HomebaseFile | DeletedHomebaseFile)[] = [];

        // Paginate through all results
        while (true) {
            const response: QueryBatchResponse = await queryBatch(this.#dotYouClient, {
                targetDrive,
                fileType: fileTypes,
                fileState: [0, 1], // 0 = active, 1 = deleted
            }, {
                maxRecords: BATCH_SIZE,
                cursorState: cursor,
                includeMetadataHeader: true,
                includeTransferHistory: false,
                ordering: 'newestFirst',
                sorting: 'anyChangeDate',
            });

            allResults.push(...response.searchResults);

            // Check if there are more results
            if (response.searchResults.length < BATCH_SIZE || !response.cursorState) {
                break; // No more pages
            }

            cursor = response.cursorState;
        }

        return allResults;
    }

    private async yieldToMainThread(): Promise<void> {
        await new Promise<void>((resolve) => setTimeout(resolve, 0));
    }
    /**
     * Get current time for saving as last sync timestamp.
     */
    getCurrentSyncTime(): number {
        return Date.now();
    }
}

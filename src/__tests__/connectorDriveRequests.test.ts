/**
 * #1543 security review: the requests on the connector drive are listed oldest first, a page at a
 * time up to MAX_REQUESTS_LISTED, each read from its header (never a payload fetch), and a file
 * that isn't a request is returned for the app to delete.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fakeDotYouClient } from './fakes';

const { mockQueryBatch, mockGetContent, mockGetHeader, mockGetPayload, mockUpload } = vi.hoisted(() => ({
    mockQueryBatch: vi.fn(),
    mockGetContent: vi.fn(),
    mockGetHeader: vi.fn(),
    mockGetPayload: vi.fn(),
    mockUpload: vi.fn(),
}));
vi.mock('@homebase-id/js-lib/core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@homebase-id/js-lib/core')>()),
    queryBatch: mockQueryBatch,
    getContentFromHeaderOrPayload: mockGetContent,
    getFileHeaderByUniqueId: mockGetHeader,
    getPayloadBytes: mockGetPayload,
    uploadFile: mockUpload,
}));

import { ConnectorDriveProvider, MAX_REQUESTS_LISTED } from '@/lib/homebase/ConnectorDriveProvider';
import { AGENT_REQUEST_DATA_TYPES } from '@/lib/homebase/config';
import { MAX_READ_LOG } from '@/lib/agent/connector';

const share = { kind: 'share', noteId: 'n', share: { access: 'public', by: 'agent:x', at: 1 } };
const file = (i: number, content: unknown) => ({
    fileId: `f${i}`,
    fileMetadata: { created: i, appData: { content: content === undefined ? undefined : JSON.stringify(content) } },
});

beforeEach(() => {
    vi.clearAllMocks();
    mockGetContent.mockImplementation(async (_c, _d, f) => JSON.parse(f.fileMetadata.appData.content));
});

describe('ConnectorDriveProvider.listRequests', () => {
    it('reads the oldest requests from their headers, and returns the files that are not requests', async () => {
        mockQueryBatch.mockResolvedValueOnce({ cursorState: 'c1', searchResults: [file(1, share), file(2, { kind: 'grant' }), file(3, undefined)] });

        const { requests, invalid } = await new ConnectorDriveProvider(fakeDotYouClient()).listRequests('share');

        expect(requests).toEqual([{ fileId: 'f1', created: 1, request: share }]);
        expect(invalid).toEqual(['f2', 'f3']);
        // A file without header content is never fetched
        expect(mockGetContent).toHaveBeenCalledTimes(2);
        expect(mockQueryBatch.mock.calls[0][2]).toMatchObject({ sorting: 'createdDate', ordering: 'oldestFirst', includeMetadataHeader: true });
    });

    it('lists each kind by its own dataType, so a flood of share requests never hides an access request', async () => {
        const access = { kind: 'access', folder: 'Work', access: 'read', by: 'agent:x', at: 1 };
        mockQueryBatch.mockResolvedValue({ cursorState: 'c', searchResults: [file(1, access), file(2, share)] });

        const { requests, invalid } = await new ConnectorDriveProvider(fakeDotYouClient()).listRequests('access');

        expect(mockQueryBatch.mock.calls[0][1]).toMatchObject({ dataType: [AGENT_REQUEST_DATA_TYPES.access] });
        expect(requests.map((r) => r.request)).toEqual([access]);
        // A share request filed as an access request is junk
        expect(invalid).toEqual(['f2']);
    });

    it('pages through, but never past MAX_REQUESTS_LISTED in one listing', async () => {
        let page = 0;
        mockQueryBatch.mockImplementation(async () => ({
            cursorState: `c${++page}`,
            searchResults: Array.from({ length: 100 }, (_, i) => file(page * 100 + i, share)),
        }));

        const { requests } = await new ConnectorDriveProvider(fakeDotYouClient()).listRequests('share');

        expect(requests).toHaveLength(MAX_REQUESTS_LISTED);
        expect(mockQueryBatch.mock.calls[1][2].cursorState).toBe('c1');
    });
});

describe('ConnectorDriveProvider.recordReads (#1559)', () => {
    const stored = (json: unknown) => {
        mockGetHeader.mockResolvedValue({ fileId: 'log', fileMetadata: { versionTag: 'v1', payloads: [] } });
        mockGetPayload.mockResolvedValue({ bytes: new TextEncoder().encode(JSON.stringify(json)) });
    };
    const written = async () => JSON.parse(await (mockUpload.mock.calls[0][3][0].payload as Blob).text());

    it('starts the log with the note id and time, nothing else', async () => {
        mockGetHeader.mockResolvedValue(null);
        mockUpload.mockResolvedValue({});

        await new ConnectorDriveProvider(fakeDotYouClient()).recordReads(['n1'], 42);

        expect(await written()).toEqual({ version: 1, reads: [{ noteId: 'n1', at: 42 }] });
    });

    it('stays under its cap, dropping the oldest read', async () => {
        stored({ version: 1, reads: Array.from({ length: MAX_READ_LOG }, (_, i) => ({ noteId: `n${i}`, at: i })) });
        mockUpload.mockResolvedValue({});

        await new ConnectorDriveProvider(fakeDotYouClient()).recordReads(['new'], 999);

        const { reads } = await written();
        expect(reads).toHaveLength(MAX_READ_LOG);
        expect(reads[0].noteId).toBe('n1');
        expect(reads.at(-1)).toEqual({ noteId: 'new', at: 999 });
        // Overwrites the one log file, guarded by its version
        expect(mockUpload.mock.calls[0][1].storageOptions.overwriteFileId).toBe('log');
        expect(mockUpload.mock.calls[0][2].versionTag).toBe('v1');
    });
});

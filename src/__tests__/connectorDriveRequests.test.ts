/**
 * #1543 security review: the requests on the connector drive are listed oldest first, a page at a
 * time up to MAX_REQUESTS_LISTED, each read from its header (never a payload fetch), and a file
 * that isn't a request is returned for the app to delete.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fakeDotYouClient } from './fakes';

const { mockQueryBatch, mockGetContent } = vi.hoisted(() => ({ mockQueryBatch: vi.fn(), mockGetContent: vi.fn() }));
vi.mock('@homebase-id/js-lib/core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@homebase-id/js-lib/core')>()),
    queryBatch: mockQueryBatch,
    getContentFromHeaderOrPayload: mockGetContent,
}));

import { ConnectorDriveProvider, MAX_REQUESTS_LISTED } from '@/lib/homebase/ConnectorDriveProvider';
import { AGENT_ACCESS_REQUEST_DATA_TYPE } from '@/lib/homebase/config';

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

        expect(mockQueryBatch.mock.calls[0][1]).toMatchObject({ dataType: [AGENT_ACCESS_REQUEST_DATA_TYPE] });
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

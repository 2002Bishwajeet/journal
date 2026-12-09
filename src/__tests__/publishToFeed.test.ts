// @vitest-environment happy-dom
/**
 * #1074: feed write access is asked for on the first Publish to feed, not at sign-in. Granted,
 * the publish goes on after the consent page; declined, nothing is published, the dialog says why,
 * and the next press asks again. A note published before updates its post. The author's summary
 * (#1360) is kept on the note and sent as the post's abstract.
 */
import { describe, it, expect, vi, beforeAll, beforeEach, afterEach } from 'vitest';
import { createElement as h } from 'react';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const state = vi.hoisted(() => ({
    missing: undefined as { url: string } | undefined,
    feedPostId: undefined as string | undefined,
    feedSummary: undefined as string | undefined,
    modified: '2026-12-04T12:00:00.000Z',
    security: { isFetchedAfterMount: true, isFetching: false, isError: false, data: {} as object | undefined },
}));
const mocks = vi.hoisted(() => ({
    saveFeedPost: vi.fn(),
    buildFeedArticle: vi.fn(),
    removeFeedPost: vi.fn(async () => {}),
    findNotesFeedPost: vi.fn(async (): Promise<unknown> => null),
    updateSearchIndexMetadata: vi.fn(async (_id: string, _title: string, metadata: { feedSummary?: string }) => {
        state.feedSummary = metadata.feedSummary;
    }),
    flushToIndexedDb: vi.fn(async () => {}),
    toastError: vi.fn(),
    toastSuccess: vi.fn(),
}));

vi.mock('@/components/auth', () => ({
    useDotYouClientContext: () => ({ getHostIdentity: () => 'me.dotyou.cloud', getRoot: () => 'https://me.dotyou.cloud' }),
}));
vi.mock('@/hooks/auth/useMissingPermissions', () => ({ useMissingPermissions: () => state.missing }));
vi.mock('@/hooks/securityContext/useSecurityContext', () => ({
    useSecurityContext: () => ({ fetch: state.security }),
}));
vi.mock('@/hooks/useNotes', () => ({
    useNotes: () => ({ get: { data: [{ docId: 'note-1', metadata: { title: 'Note', feedPostId: state.feedPostId, feedSummary: state.feedSummary, timestamps: { modified: state.modified } } }] } }),
}));
vi.mock('@/hooks/useSyncService', () => ({ useSyncService: () => ({ syncNote: vi.fn(async () => {}) }) }));
vi.mock('@/lib/db', () => ({
    getDocumentUpdates: vi.fn(async () => []),
    getSyncRecord: vi.fn(async () => ({ remoteFileId: 'file-1' })),
    getSearchIndexEntry: vi.fn(async () => ({ title: 'Note', metadata: { title: 'Note', feedSummary: state.feedSummary } })),
    updateSearchIndexMetadata: mocks.updateSearchIndexMetadata,
    flushToIndexedDb: mocks.flushToIndexedDb,
    updateSyncStatus: vi.fn(),
}));
vi.mock('@homebase-id/js-lib/core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@homebase-id/js-lib/core')>()),
    getFileHeader: vi.fn(async () => null),
}));
vi.mock('@/lib/share/feedArticle', () => ({
    buildFeedArticle: mocks.buildFeedArticle,
    saveFeedPost: mocks.saveFeedPost,
    removeFeedPost: mocks.removeFeedPost,
    findNotesFeedPost: mocks.findNotesFeedPost,
    feedPostUrl: (identity: string, id: string) => `https://${identity}/posts/public-posts/${id}`,
}));
vi.mock('sonner', () => ({ toast: { error: mocks.toastError, success: mocks.toastSuccess } }));

import { FEED_CONSENT_PENDING_KEY, FEED_PERMISSION_MESSAGE, usePublishToFeed } from '@/hooks/usePublishToFeed';
import { getSyncRecord } from '@/lib/db';

type Api = ReturnType<typeof usePublishToFeed>;
let root: ReturnType<typeof createRoot> | undefined;

async function mount(client = new QueryClient({ defaultOptions: { mutations: { retry: false } } })) {
    const result = { current: null as Api | null };
    function Probe() {
        result.current = usePublishToFeed('note-1');
        return null;
    }
    const render = () => act(async () => root!.render(h(QueryClientProvider, { client }, h(Probe))));
    root = createRoot(document.createElement('div'));
    await render();
    // rerender: the note list's live query emitting new metadata
    return Object.assign(() => result.current!, { rerender: render });
}
const unmount = async () => {
    await act(async () => root?.unmount());
    root = undefined;
};

const CONSENT_URL = 'https://me.dotyou.cloud/owner/appupdate?feed';
const assign = vi.fn();

beforeAll(() => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
});
beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    state.missing = undefined;
    state.feedPostId = undefined;
    state.feedSummary = undefined;
    state.modified = '2026-12-04T12:00:00.000Z';
    state.security = { isFetchedAfterMount: true, isFetching: false, isError: false, data: {} };
    mocks.buildFeedArticle.mockResolvedValue({ content: {}, files: [] });
    mocks.saveFeedPost.mockResolvedValue('post-1');
    vi.spyOn(window.location, 'assign').mockImplementation(assign);
});
afterEach(unmount);

describe('usePublishToFeed', () => {
    it('publishes without asking when the app can already write to the feed', async () => {
        const api = await mount();
        await act(() => api().publish(''));

        expect(assign).not.toHaveBeenCalled();
        expect(mocks.saveFeedPost).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'note-1', undefined);
        expect(mocks.updateSearchIndexMetadata).toHaveBeenCalledWith('note-1', 'Note', expect.objectContaining({ feedPostId: 'post-1' }));
        expect(mocks.toastSuccess).toHaveBeenCalledWith('Published to your feed');
    });

    it('asks for feed write access on the first Publish and publishes once it is granted', async () => {
        state.missing = { url: CONSENT_URL };
        const api = await mount();
        await act(() => api().publish(''));

        expect(assign).toHaveBeenCalledWith(CONSENT_URL);
        expect(sessionStorage.getItem(FEED_CONSENT_PENDING_KEY)).toMatch(/^note-1 \d+$/);
        expect(mocks.saveFeedPost).not.toHaveBeenCalled();

        // Back from the consent page with the grant: the reopened dialog publishes
        await unmount();
        state.missing = undefined;
        await mount();
        await act(async () => {});

        expect(mocks.saveFeedPost).toHaveBeenCalledTimes(1);
        expect(sessionStorage.getItem(FEED_CONSENT_PENDING_KEY)).toBeNull();
    });

    it('leaves the note unpublished when the access is declined, says so, and asks again on the next press', async () => {
        state.missing = { url: CONSENT_URL };
        sessionStorage.setItem(FEED_CONSENT_PENDING_KEY, `note-1 ${Date.now()}`);
        const api = await mount();

        expect(mocks.saveFeedPost).not.toHaveBeenCalled();
        expect(mocks.updateSearchIndexMetadata).not.toHaveBeenCalled();
        expect(mocks.toastError).toHaveBeenCalledWith(FEED_PERMISSION_MESSAGE);
        expect(api().permissionDeclined).toBe(true);
        expect(api().isPublished).toBe(false);

        await act(() => api().publish(''));
        expect(assign).toHaveBeenCalledWith(CONSENT_URL);
    });

    it('updates the post published before', async () => {
        state.feedPostId = 'post-1';
        const api = await mount();
        expect(api().isPublished).toBe(true);
        await act(() => api().publish(''));

        expect(mocks.saveFeedPost).toHaveBeenCalledWith(expect.anything(), expect.anything(), 'note-1', 'post-1');
        expect(mocks.updateSearchIndexMetadata).not.toHaveBeenCalled();
        expect(mocks.toastSuccess).toHaveBeenCalledWith('Updated on your feed');
    });

    it('ignores a consent flag left long ago by backing out of the consent page', async () => {
        sessionStorage.setItem(FEED_CONSENT_PENDING_KEY, `note-1 ${Date.now() - 60 * 60 * 1000}`);
        const api = await mount();
        await act(async () => {});

        expect(mocks.saveFeedPost).not.toHaveBeenCalled();
        expect(mocks.toastError).not.toHaveBeenCalled();
        expect(api().permissionDeclined).toBe(false);
    });

    it('keeps the button busy in a Share dialog reopened mid-publish, so no second post is made', async () => {
        let finish!: (id: string) => void;
        mocks.saveFeedPost.mockReturnValue(new Promise<string>((resolve) => (finish = resolve)));
        const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
        const first = await mount(client);
        let pending!: Promise<void>;
        await act(async () => {
            pending = first().publish('');
        });

        await unmount();
        const api = await mount(client);
        expect(api().isPublishing).toBe(true);
        expect(api().canPublish).toBe(false);
        await act(() => api().publish(''));
        expect(mocks.saveFeedPost).toHaveBeenCalledTimes(1);

        await act(async () => {
            finish('post-1');
            await pending;
        });
    });

    it('publishes nothing while the note is not on the server, as its images would be left out', async () => {
        vi.mocked(getSyncRecord).mockResolvedValueOnce(null);
        const api = await mount();
        await act(() => api().publish(''));

        expect(mocks.saveFeedPost).not.toHaveBeenCalled();
        expect(mocks.toastError).toHaveBeenCalledWith('Failed to publish to your feed');
    });

    it('keeps the note unpublished when the feed refuses the post', async () => {
        mocks.saveFeedPost.mockRejectedValue(new Error('403'));
        const api = await mount();
        await act(() => api().publish(''));

        expect(mocks.updateSearchIndexMetadata).not.toHaveBeenCalled();
        expect(mocks.toastError).toHaveBeenCalledWith('Failed to publish to your feed');
        expect(api().isPublishing).toBe(false);
    });

    it('saves the summary on the note and sends it', async () => {
        const api = await mount();
        await act(() => api().publish('  A short trip report.  '));

        expect(mocks.updateSearchIndexMetadata).toHaveBeenCalledWith('note-1', 'Note', expect.objectContaining({ feedSummary: 'A short trip report.' }));
        expect(mocks.buildFeedArticle).toHaveBeenCalledWith(expect.objectContaining({ summary: 'A short trip report.' }));

        // Reopened, the field shows it
        await unmount();
        expect((await mount())().summary).toBe('A short trip report.');
    });

    it('reuses the saved summary on a republish without saving it again', async () => {
        state.feedPostId = 'post-1';
        state.feedSummary = 'Saved before.';
        const api = await mount();
        expect(api().summary).toBe('Saved before.');
        await act(() => api().publish('Saved before.'));

        expect(mocks.buildFeedArticle).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Saved before.' }));
        expect(mocks.updateSearchIndexMetadata).not.toHaveBeenCalled();
    });

    it('sends no summary when the field is empty, and clears one saved before', async () => {
        state.feedPostId = 'post-1';
        state.feedSummary = 'Saved before.';
        const api = await mount();
        await act(() => api().publish('   '));

        expect(state.feedSummary).toBeUndefined();
        expect(mocks.buildFeedArticle).toHaveBeenCalledWith(expect.objectContaining({ summary: undefined }));
    });

    it('keeps the summary through the consent page and sends it once access is granted', async () => {
        state.missing = { url: CONSENT_URL };
        const api = await mount();
        await act(() => api().publish('Written before asking.'));

        expect(state.feedSummary).toBe('Written before asking.');
        expect(mocks.flushToIndexedDb.mock.invocationCallOrder[0]).toBeLessThan(assign.mock.invocationCallOrder[0]);

        await unmount();
        state.missing = undefined;
        await mount();
        await act(async () => {});

        expect(mocks.buildFeedArticle).toHaveBeenCalledWith(expect.objectContaining({ summary: 'Written before asking.' }));
    });

    describe('Remove from feed (#1593)', () => {
        it('deletes the post and leaves the note with an empty feedPostId and no summary', async () => {
            state.feedPostId = 'post-1';
            state.feedSummary = 'Saved before.';
            const api = await mount();
            await act(() => api().remove());

            expect(mocks.removeFeedPost).toHaveBeenCalledWith(expect.anything(), 'note-1', 'post-1');
            const metadata = mocks.updateSearchIndexMetadata.mock.calls[0][2] as Record<string, unknown>;
            expect(metadata.feedPostId).toBe('');
            expect(metadata.feedSummary).toBeUndefined();
            expect(mocks.toastSuccess).toHaveBeenCalledWith('Removed from your feed');
        });

        it('keeps the note on the feed when the post could not be deleted', async () => {
            state.feedPostId = 'post-1';
            mocks.removeFeedPost.mockRejectedValueOnce(new Error('403'));
            const api = await mount();
            await act(() => api().remove());

            expect(mocks.updateSearchIndexMetadata).not.toHaveBeenCalled();
            expect(mocks.toastError).toHaveBeenCalledWith('Failed to remove from your feed');
            expect(api().isRemoving).toBe(false);
        });

        it('reads when the post went up, and links to it', async () => {
            state.feedPostId = 'post-1';
            mocks.findNotesFeedPost.mockResolvedValueOnce({ fileMetadata: { created: 1, appData: { userDate: 1764806400000, content: {} } } });
            const api = await mount();

            await vi.waitFor(() => expect(api().postedAt).toBe(1764806400000));
            expect(api().postUrl).toBe('https://me.dotyou.cloud/posts/public-posts/post-1');
        });

        it('is up to date until the note or the summary changes after the post', async () => {
            state.feedPostId = 'post-1';
            state.feedSummary = 'Rooftops.';
            const updated = Date.parse('2026-12-04T13:00:00.000Z');
            mocks.findNotesFeedPost.mockResolvedValue({ fileMetadata: { created: 1, updated, appData: { userDate: 1, content: { abstract: 'Rooftops.' } } } });
            const api = await mount();
            await vi.waitFor(() => expect(api().disabledReason).toBe('Up to date'));

            // A summary typed but not yet saved
            await act(async () => api().onSummaryInput('Rooftops and ferries.'));
            expect(api().disabledReason).toBeUndefined();
            await act(async () => api().onSummaryInput('Rooftops.'));
            expect(api().disabledReason).toBe('Up to date');

            // An edit after the post's last update
            await unmount();
            state.modified = '2026-12-04T14:00:00.000Z';
            const edited = await mount();
            await vi.waitFor(() => expect(edited().postedAt).toBe(1));
            expect(edited().disabledReason).toBeUndefined();
            mocks.findNotesFeedPost.mockReset();
        });

        it('is not up to date once an agent edit merged after the post shows in the open dialog (#1603)', async () => {
            state.feedPostId = 'post-1';
            const updated = Date.parse('2026-12-04T13:00:00.000Z');
            mocks.findNotesFeedPost.mockResolvedValue({ fileMetadata: { created: 1, updated, appData: { userDate: 1, content: { abstract: '' } } } });
            const api = await mount();
            await vi.waitFor(() => expect(api().disabledReason).toBe('Up to date'));

            // The connector pass sets the note's modified to the agent's edit time (#1600), and the
            // note list's live query re-renders the dialog with it
            state.modified = new Date(updated + 60_000).toISOString();
            await api.rerender();
            expect(api().disabledReason).toBeUndefined();
            expect(api().canPublish).toBe(true);
            mocks.findNotesFeedPost.mockReset();
        });

        it('says why the button is off while the feed access is unknown', async () => {
            state.security = { isFetchedAfterMount: false, isFetching: true, isError: false, data: undefined };
            const api = await mount();
            expect(api().canPublish).toBe(false);
            expect(api().disabledReason).toBe('Checking feed access…');

            await unmount();
            state.security = { isFetchedAfterMount: true, isFetching: false, isError: true, data: undefined };
            const offline = await mount();
            expect(offline().disabledReason).toBe("Can't reach your Homebase");
        });

        it('treats an emptied feedPostId as not on the feed', async () => {
            state.feedPostId = '';
            const api = await mount();

            expect(api().isPublished).toBe(false);
            expect(api().postUrl).toBeUndefined();
            expect(mocks.findNotesFeedPost).not.toHaveBeenCalled();
        });
    });
});

// @vitest-environment happy-dom
/**
 * #1416, #1593: the Share dialog's feed area. Not posted, it previews the post and publishes it;
 * posted, it says so, copies the post's link, and removes the post after a confirm.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, createElement, createRef } from 'react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => ({ getHostIdentity: () => 'alice.dotyou.cloud' }) }));
vi.mock('@/components/author/AuthorImage', () => ({ AuthorImage: () => null }));

vi.mock('@/hooks/useNotes', () => ({ useNotes: () => ({ setShareCard: { mutateAsync: vi.fn() } }) }));
vi.mock('@/hooks/useSyncService', () => ({ useSyncService: () => ({ syncNote: vi.fn() }) }));
vi.mock('@/lib/db', () => ({ getSyncRecord: vi.fn(async () => undefined) }));

import { ShareToFeed } from '@/components/share/ShareToFeed';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SharePublicLink } from '@/components/share/SharePublicLink';
import type { DocumentMetadata } from '@/types';

const POST_URL = 'https://alice.dotyou.cloud/posts/public-posts/abc-1';

let root: Root;
let host: HTMLElement;
beforeEach(() => {
    host = document.createElement('div');
    document.body.appendChild(host);
    root = createRoot(host);
});
afterEach(() => { act(() => root.unmount()); host.remove(); });

function feed(overrides: Record<string, unknown> = {}) {
    return {
        publish: vi.fn(async () => {}),
        summary: '',
        onSummaryInput: vi.fn(),
        saveSummary: vi.fn(async () => {}),
        isPublishing: false,
        isPublished: false,
        postUrl: undefined as string | undefined,
        postedAt: undefined as number | undefined,
        disabledReason: undefined as string | undefined,
        canPublish: true,
        needsPermission: false,
        permissionDeclined: false,
        remove: vi.fn(async () => {}),
        isRemoving: false,
        ...overrides,
    };
}

function render(api: ReturnType<typeof feed>, inSheet = false, image?: string) {
    act(() => root.render(createElement(ShareToFeed, {
        feed: api,
        summaryRef: createRef<HTMLTextAreaElement>(),
        noteTitle: 'Three days in Lisbon',
        image,
        inSheet,
    })));
}
const text = () => document.body.textContent ?? '';
const button = (name: string) =>
    [...document.querySelectorAll('button')].find((b) => b.textContent?.trim() === name || b.getAttribute('aria-label') === name);

describe('the Share dialog feed area', () => {
    it('not posted, previews the post and publishes it with the summary', async () => {
        const api = feed({ summary: 'Rooftops and ferries.' });
        render(api);

        expect(text()).toContain('Your feed');
        expect(text()).toContain('Preview');
        expect(text()).toContain('alice.dotyou.cloud');
        expect(text()).toContain('Three days in Lisbon');
        expect(button('Copy post link')).toBeUndefined();
        await act(async () => { button('Publish to feed')!.click(); });
        expect(api.publish).toHaveBeenCalledWith('Rooftops and ferries.');
    });

    it('asks for feed access ahead of the first post', () => {
        render(feed({ needsPermission: true }));
        expect(text()).toContain('The first post asks Homebase for permission');
    });

    it('posted, says when and copies the post link', async () => {
        const writeText = vi.fn(async () => {});
        Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
        render(feed({ isPublished: true, postUrl: POST_URL, postedAt: Date.UTC(2026, 11, 4, 12) }));

        expect(text()).toContain('On your feed');
        expect(text()).toContain('Posted Dec 4, 2026. The post is a copy');
        expect(button('Update on feed')).toBeDefined();
        await act(async () => { button('Copy post link')!.click(); });
        expect(writeText).toHaveBeenCalledWith(POST_URL);
    });

    it('posted and unchanged since, says Up to date and Update on feed is disabled', () => {
        render(feed({ isPublished: true, postUrl: POST_URL, canPublish: false, disabledReason: 'Up to date' }));
        expect(text()).toContain('Up to date');
        expect((button('Update on feed') as HTMLButtonElement).disabled).toBe(true);
        render(feed({ isPublished: true, postUrl: POST_URL }));
        expect(text()).not.toContain('Up to date');
        expect((button('Update on feed') as HTMLButtonElement).disabled).toBe(false);
    });

    it('on a phone, leaves Publish and Update to the sheet footer', () => {
        render(feed(), true);
        expect(button('Publish to feed')).toBeUndefined();
        render(feed({ isPublished: true, postUrl: POST_URL }), true);
        expect(button('Update on feed')).toBeUndefined();
        expect(button('More feed actions')).toBeDefined();
    });

    it('removes the post only after the confirm', async () => {
        const api = feed({ isPublished: true, postUrl: POST_URL });
        render(api, true);

        await act(async () => { button('More feed actions')!.click(); });
        await act(async () => { button('Remove from feed')!.click(); });
        expect(api.remove).not.toHaveBeenCalled();
        expect(text()).toContain('Remove from your feed?');

        await act(async () => { button('Remove')!.click(); });
        expect(api.remove).toHaveBeenCalledTimes(1);
    });

    // #1526: the feed post carries the note's cover, private or not; the preview shows it, or no image.
    it('shows the cover on a private note\'s feed post', () => {
        render(feed({ isPublished: true, postUrl: POST_URL }), false, 'blob:cover');
        expect(document.querySelector('img')?.getAttribute('src')).toBe('blob:cover');
    });
    it('shows no image when the note has no cover image', () => {
        render(feed({ isPublished: true, postUrl: POST_URL }));
        expect(document.querySelector('img')).toBeNull();
    });

    // #1526: a public note with no feed post keeps its Link preview: the card image, else the app icon.
    it('leaves a public note without a feed post\'s Link preview as it was', () => {
        const preview = (cardImage?: string) => act(() => root.render(createElement(QueryClientProvider, { client: new QueryClient() }, createElement(SharePublicLink, {
            noteId: 'n1',
            noteTitle: 'Lisbon',
            metadata: { isPublic: true } as DocumentMetadata,
            shareUrl: 'https://alice.dotyou.cloud/n1',
            publishing: { privateLinks: [], isMakingPublic: false, isMakingPrivate: false } as never,
            card: { description: 'desc' } as never,
            cardImage,
            onMakePublic: vi.fn(),
            askingAboutLinks: false,
            setAskingAboutLinks: vi.fn(),
        }))));
        const img = () => document.querySelector('section[aria-label="Link preview"] img')?.getAttribute('src');
        preview('blob:card');
        expect(img()).toBe('blob:card');
        preview(undefined);
        expect(img()).toBe('/logo.webp');
    });
});

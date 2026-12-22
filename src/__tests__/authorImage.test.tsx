// @vitest-environment happy-dom
/** The sidebar and the Share pill's "People with access": our own photo from our public image (fetched over CORS and kept on the device as a data: URL), and initials while a contact loads. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, createElement } from 'react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
    useContact: vi.fn(() => ({ fetch: { data: undefined, isLoading: true } })),
    useIsConnected: vi.fn(() => ({ data: null })),
}));

vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => ({ getHostIdentity: () => 'me.example.com' }) }));
vi.mock('@/hooks/useContact', () => ({ useContact: mocks.useContact }));
vi.mock('@/hooks/connections/useIsConnected', () => ({ useIsConnected: mocks.useIsConnected }));

import { AuthorImage, OwnerImage } from '@/components/author/AuthorImage';
import { OWNER_PHOTO_KEY } from '@/lib/storage';
import { PersonLabel } from '@/components/share/SharePeopleSection';

const PHOTO = 'https://me.example.com/pub/image';
const jpeg = (body = 'jpeg') => new Response(new Blob([body], { type: 'image/jpeg' }));
const dataUrl = (body = 'jpeg') => `data:image/jpeg;base64,${btoa(body)}`;
const saveCopy = (identity: string, photo: string) => localStorage.setItem(OWNER_PHOTO_KEY, JSON.stringify({ identity, photo }));
const savedPhoto = () => JSON.parse(localStorage.getItem(OWNER_PHOTO_KEY) ?? 'null')?.photo;

const img = () => container.querySelector('img');
const render = (element = createElement(OwnerImage, { size: 'xs' })) => act(async () => root.render(element));
const settle = () => act(() => new Promise<void>((resolve) => setTimeout(resolve, 20)));
// React holds updates until act() ends, so each poll is one act()
const photoShows = (src: string) =>
    vi.waitFor(async () => {
        await settle();
        expect(img()?.getAttribute('src')).toBe(src);
    });

let container: HTMLDivElement;
let root: Root;
const fetchMock = vi.fn();

beforeEach(() => {
    fetchMock.mockReset().mockImplementation(async () => jpeg());
    vi.stubGlobal('fetch', fetchMock);
    localStorage.clear();
    localStorage.setItem('identity', 'me.example.com');
    container = document.createElement('div');
    document.body.appendChild(container);
    root = createRoot(container);
    mocks.useContact.mockClear();
    mocks.useIsConnected.mockClear();
});

afterEach(() => {
    act(() => root.unmount());
    container.remove();
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
});

describe('OwnerImage', () => {
    it("shows the host identity's initials and public photo, not the app host's", async () => {
        expect(window.location.hostname).not.toBe('me.example.com');
        fetchMock.mockImplementation(() => new Promise(() => {}));
        await render();

        expect(container.textContent).toBe('ME');
        expect(fetchMock).toHaveBeenCalledWith(PHOTO, { cache: 'no-cache' });
    });

    it('fits the initials to the circle instead of the 40px fallback default', () => {
        act(() => root.render(createElement(OwnerImage, { size: 'custom', className: 'size-9' })));

        const fallback = container.firstElementChild!.firstElementChild!;
        expect(fallback.className).toContain('size-full');
        expect(fallback.className).not.toContain('h-10');
    });

    it('shows the fetched photo and saves a copy', async () => {
        await render();
        await photoShows(dataUrl());

        expect(container.textContent).toBe('');
        expect(savedPhoto()).toBe(dataUrl());
    });

    it('shows the saved copy on the first render, offline too, never the initials', () => {
        saveCopy('me.example.com', dataUrl('old'));
        fetchMock.mockRejectedValue(new TypeError('offline'));
        act(() => root.render(createElement(OwnerImage, { size: 'xs' })));

        expect(img()!.getAttribute('src')).toBe(dataUrl('old'));
        expect(container.textContent).toBe('');
    });

    it.each([
        ['online', () => window.dispatchEvent(new Event('online'))],
        ['the foreground', () => document.dispatchEvent(new Event('visibilitychange'))],
    ])('loads the photo after a failed download when the app comes back: %s', async (_, comeBack) => {
        fetchMock.mockRejectedValueOnce(new TypeError('offline'));
        await render();
        expect(container.textContent).toBe('ME');

        act(comeBack);
        await photoShows(dataUrl());
    });

    it('replaces the copy when the photo changed', async () => {
        saveCopy('me.example.com', dataUrl('old'));
        fetchMock.mockImplementation(async () => jpeg('new'));
        await render();
        await photoShows(dataUrl('new'));

        expect(savedPhoto()).toBe(dataUrl('new'));
    });

    it('goes back to initials and drops the copy for a removed photo (404)', async () => {
        saveCopy('me.example.com', dataUrl('old'));
        fetchMock.mockResolvedValue(new Response(null, { status: 404 }));
        await render();
        await settle();

        expect(img()).toBeNull();
        expect(container.textContent).toBe('ME');
        expect(localStorage.getItem(OWNER_PHOTO_KEY)).toBeNull();
    });

    it('keeps the copy when the server fails', async () => {
        saveCopy('me.example.com', dataUrl('old'));
        fetchMock.mockResolvedValue(new Response(null, { status: 503 }));
        await render();
        await settle();

        expect(img()!.getAttribute('src')).toBe(dataUrl('old'));
        expect(savedPhoto()).toBe(dataUrl('old'));
    });

    it('saves no copy once another tab signed out', async () => {
        await render();
        await photoShows(dataUrl());
        localStorage.clear();
        fetchMock.mockClear();
        await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
        await settle();

        expect(fetchMock).toHaveBeenCalled();
        expect(savedPhoto()).toBeUndefined();
    });

    it('never shows the copy of another identity', async () => {
        saveCopy('sam.example.com', dataUrl('sam'));
        fetchMock.mockRejectedValue(new TypeError('offline'));
        await render();

        expect(img()).toBeNull();
        expect(container.textContent).toBe('ME');
    });
});

describe('AuthorImage', () => {
    it('falls back to the owner when no identity is given', async () => {
        await render(createElement(AuthorImage, {}));

        expect(mocks.useContact).not.toHaveBeenCalled();
        await photoShows(dataUrl());
    });

    it("loads the signed-in identity's public photo straight away, with initials until it arrives", async () => {
        act(() => root.render(createElement(AuthorImage, { odinId: 'me.example.com', excludeLink: true })));

        // No contact lookup of ourselves over peer before the photo can start
        expect(mocks.useContact).not.toHaveBeenCalled();
        expect(mocks.useIsConnected).not.toHaveBeenCalled();
        expect(fetchMock).toHaveBeenCalledWith(PHOTO, { cache: 'no-cache' });
        expect(container.textContent).toBe('ME');

        await photoShows(dataUrl());
        expect(container.textContent).toBe('');
    });

    it('keeps our initials when the public photo does not decode', async () => {
        await render(createElement(AuthorImage, { odinId: 'me.example.com', excludeLink: true }));
        await photoShows(dataUrl());
        act(() => img()!.dispatchEvent(new Event('error')));

        expect(img()).toBeNull();
        expect(container.textContent).toBe('ME');
    });

    it("shows someone else's initials, not a spinner, while their contact loads", () => {
        act(() => root.render(createElement(AuthorImage, { odinId: 'sam.example.com', excludeLink: true })));

        expect(mocks.useContact).toHaveBeenCalled();
        expect(container.querySelector('svg')).toBeNull();
        expect(container.textContent).toBe('SE');
    });
});

describe('PersonLabel', () => {
    it('shows our identity without a contact lookup of ourselves', () => {
        act(() => root.render(createElement(PersonLabel, { odinId: 'me.example.com' })));

        expect(mocks.useContact).toHaveBeenCalledWith(expect.objectContaining({ odinId: undefined }));
        expect(container.textContent).toBe('me.example.com');
    });

    it("looks up someone else's name in their contact", () => {
        act(() => root.render(createElement(PersonLabel, { odinId: 'sam.example.com' })));

        expect(mocks.useContact).toHaveBeenCalledWith(expect.objectContaining({ odinId: 'sam.example.com' }));
    });
});

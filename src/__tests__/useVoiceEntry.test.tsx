// @vitest-environment happy-dom
/**
 * #1258: the voice-note entry points show only in the native app, with the premium module,
 * when a speech engine is available; opening one goes to /voice with router state that starts
 * recording into the current folder, or to the paywall when the app is read-only; the tray
 * event does the same.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, createElement } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({
    speechAvailable: vi.fn<() => Promise<boolean>>(),
    premium: { voiceNotes: null as { speechAvailable: () => Promise<boolean> } | null },
    openPaywall: vi.fn(),
    unlisten: vi.fn(),
    listenTrayVoice: vi.fn<(handler: () => void) => Promise<() => void>>(),
    navigate: vi.fn(),
    canEdit: true,
}));

vi.mock('@premium', () => ({
    get voiceNotes() {
        return mocks.premium.voiceNotes;
    },
    openPaywall: mocks.openPaywall,
    listenTrayVoice: mocks.listenTrayVoice,
}));
vi.mock('react-router-dom', () => ({ useNavigate: () => mocks.navigate }));
vi.mock('@/hooks/useCanEdit', () => ({ useCanEdit: () => mocks.canEdit }));

import { useOpenVoice, useTrayVoice, useVoiceAvailable } from '@/hooks/useVoiceEntry';

let root: Root;
const seen = { available: false, open: () => {} };
const TARGET = { folderId: 'work', tags: ['ideas'] };
/** In-app entry points start recording through router state, into the folder the user is in. */
const ENTRY = { state: { start: true, folderId: 'work', tags: ['ideas'] } };

function Probe() {
    Object.assign(seen, { available: useVoiceAvailable(), open: useOpenVoice(TARGET) });
    useTrayVoice(seen.available ? seen.open : undefined);
    return null;
}

const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 0)); });

async function mount() {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    await act(async () => {
        root.render(createElement(QueryClientProvider, { client }, createElement(Probe)));
    });
    await flush();
}

const setNative = (on: boolean) => {
    if (on) window.__JOURNAL_NATIVE__ = { platform: 'ios', plugins: [] };
    else delete (window as { __JOURNAL_NATIVE__?: unknown }).__JOURNAL_NATIVE__;
};

beforeEach(() => {
    vi.clearAllMocks();
    mocks.canEdit = true;
    mocks.premium.voiceNotes = { speechAvailable: mocks.speechAvailable };
    mocks.speechAvailable.mockResolvedValue(true);
    mocks.listenTrayVoice.mockResolvedValue(mocks.unlisten);
    root = createRoot(document.createElement('div'));
});

afterEach(async () => {
    await act(async () => { root.unmount(); });
    setNative(false);
});

describe('voice entry visibility', () => {
    it('shows in the native app with the premium module and a speech engine', async () => {
        setNative(true);
        await mount();
        expect(seen.available).toBe(true);
    });

    it('is hidden in the PWA, without asking the engine', async () => {
        await mount();
        expect(seen.available).toBe(false);
        expect(mocks.speechAvailable).not.toHaveBeenCalled();
        expect(mocks.listenTrayVoice).not.toHaveBeenCalled();
    });

    it('is hidden in a native build without the submodule (voiceNotes is null)', async () => {
        setNative(true);
        mocks.premium.voiceNotes = null;
        await mount();
        expect(seen.available).toBe(false);
    });

    it('is hidden when no speech engine is available', async () => {
        setNative(true);
        mocks.speechAvailable.mockResolvedValue(false);
        await mount();
        expect(seen.available).toBe(false);
    });
});

describe('opening the voice note', () => {
    it('goes to the capture screen, starting at once into the current folder', async () => {
        setNative(true);
        await mount();
        seen.open();
        expect(mocks.navigate).toHaveBeenCalledWith('/voice', ENTRY);
        expect(mocks.openPaywall).not.toHaveBeenCalled();
    });

    it('opens the paywall instead when the app is read-only', async () => {
        setNative(true);
        mocks.canEdit = false;
        await mount();
        seen.open();
        await flush();
        expect(mocks.openPaywall).toHaveBeenCalledTimes(1);
        expect(mocks.navigate).not.toHaveBeenCalled();
    });

    it('opens from the tray event, and stops listening on unmount', async () => {
        setNative(true);
        await mount();
        expect(mocks.listenTrayVoice).toHaveBeenCalledTimes(1);
        await act(async () => { mocks.listenTrayVoice.mock.calls[0][0](); });
        expect(mocks.navigate).toHaveBeenCalledWith('/voice', ENTRY);

        await act(async () => { root.unmount(); });
        expect(mocks.unlisten).toHaveBeenCalledTimes(1);
        root = createRoot(document.createElement('div'));
    });
});

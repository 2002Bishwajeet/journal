// @vitest-environment happy-dom
/** NativeBridge (#1097): mounts the bridge with the app's entitlement, in the iOS app only. */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { createElement as h, act } from 'react';
import { createRoot } from 'react-dom/client';

const useNativeBridge = vi.hoisted(() => vi.fn());
vi.mock('@/hooks/useNativeBridge', () => ({ useNativeBridge }));
vi.mock('@premium', () => ({
    useEntitlement: () => ({ status: 'trial', canEdit: true, trialEndsAt: '2026-06-13T12:00:00.000Z', refresh: async () => {} }),
}));

import { NativeBridge } from '@/components/native/NativeBridge';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

async function mount(platform: 'ios' | 'macos') {
    window.__JOURNAL_NATIVE__ = { platform, plugins: ['journal-bridge'] };
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(h(NativeBridge)));
    await act(async () => new Promise((resolve) => setTimeout(resolve, 0)));
    await act(async () => root.unmount());
}

afterEach(() => {
    delete window.__JOURNAL_NATIVE__;
    useNativeBridge.mockClear();
});

describe('NativeBridge', () => {
    it("gives the bridge the app's licence on iOS", async () => {
        await mount('ios');
        expect(useNativeBridge).toHaveBeenCalledWith({ state: 'trial', trialEndsAt: '2026-06-13T12:00:00.000Z' });
    });

    it('mounts nothing where the plugin is only listed', async () => {
        await mount('macos');
        expect(useNativeBridge).not.toHaveBeenCalled();
    });
});

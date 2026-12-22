// @vitest-environment happy-dom
/** #1664: the Share dialog reads the note's drive again each time it opens, so Editor follows a move. */
import { describe, it, expect, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { act, createElement, useEffect } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const mocks = vi.hoisted(() => ({ record: { remoteFileId: 'f1' } as { remoteFileId: string; zkDrive?: boolean } }));
vi.mock('@/lib/db', () => ({ getSyncRecord: async () => mocks.record }));
vi.mock('@/lib/homebase/noteDrive', () => ({ onZkDrive: (r: { zkDrive?: boolean }) => !!r.zkDrive }));

import { useNoteOnZkDrive } from '@/hooks/useNoteOnZkDrive';

const flush = () => act(async () => { for (let i = 0; i < 5; i++) await new Promise((r) => setTimeout(r, 0)); });

describe('useNoteOnZkDrive', () => {
    it('reads a moved note again when the dialog reopens, within the app default staleTime', async () => {
        const client = new QueryClient({ defaultOptions: { queries: { staleTime: 1000 * 60 * 5 } } });
        const latest: { current?: boolean } = {};
        function Dialog() {
            const value = useNoteOnZkDrive('n1', undefined, true);
            useEffect(() => { latest.current = value; });
            return null;
        }
        const open = async () => {
            const root = createRoot(document.createElement('div'));
            await act(async () => root.render(createElement(QueryClientProvider, { client }, createElement(Dialog))));
            await flush();
            return root;
        };

        const first = await open();
        expect(latest.current).toBe(false);
        act(() => first.unmount());

        mocks.record = { remoteFileId: 'f2', zkDrive: true };
        const second = await open();
        expect(latest.current).toBe(true);
        act(() => second.unmount());
    });
});

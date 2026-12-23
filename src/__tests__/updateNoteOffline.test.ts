// @vitest-environment happy-dom
/** #1691: a title is a local write, so it reaches the database without a network connection. */
import { it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { createElement as h, act } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { createTestDatabase, closeTestDatabase } from './testDb';

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
vi.mock('@/hooks/useSyncService', () => ({ useSyncService: () => ({}) }));
vi.mock('@/hooks/useLiveQuery', () => ({ useLiveQuery: () => ({ data: [], isLoading: false }) }));
vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => ({}) }));

import { setTestDb } from './pgliteMock';
import { getSearchIndexEntry, upsertSearchIndex } from '@/lib/db/queries';
import { useNotes } from '@/hooks/useNotes';

const NOTE = '40000000-0000-0000-0000-000000000001';

beforeAll(async () => { setTestDb(await createTestDatabase()); });
afterAll(async () => { await closeTestDatabase(); });
afterEach(() => onlineManager.setOnline(true));

it('writes a title while offline', async () => {
    const now = new Date().toISOString();
    const metadata = { title: 'Old', folderId: 'main', timestamps: { created: now, modified: now }, excludeFromAI: false };
    await upsertSearchIndex({ docId: NOTE, title: 'Old', plainTextContent: '', metadata });
    let api!: ReturnType<typeof useNotes>;
    const Probe = () => {
        api = useNotes();
        return null;
    };
    const root = createRoot(document.createElement('div'));
    await act(async () => root.render(h(QueryClientProvider, { client: new QueryClient() }, h(Probe))));

    onlineManager.setOnline(false);
    void api.updateNote.mutateAsync({ docId: NOTE, metadata: { ...metadata, title: 'New' } });
    await vi.waitFor(async () => expect((await getSearchIndexEntry(NOTE))?.title).toBe('New'));
    act(() => root.unmount());
});

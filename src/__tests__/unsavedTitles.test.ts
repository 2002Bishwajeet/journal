/** #1691: a title whose database write was lost with the page is restored at the next boot. Real DB. */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { createTestDatabase, closeTestDatabase, resetTestDatabase } from './testDb';
import type { DocumentMetadata } from '@/types';

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
import { setTestDb } from './pgliteMock';
import { getSearchIndexEntry, getSyncRecord, updateSearchIndexMetadata, upsertSearchIndex, upsertSyncRecord } from '@/lib/db';
import { TitleSaver } from '@/lib/yjs/titleSaver';
import { discardAllUnsavedEdits, removeAllUnsavedCopies, restoreUnsavedTitles } from '@/lib/yjs/unsavedEdits';

const DOC_ID = '22222222-2222-2222-2222-222222222222';
const KEY = `journal-unsaved-title:${DOC_ID}`;
const BEFORE = '2026-06-10T11:00:00.000Z';
const LATER = '2100-01-01T00:00:00.000Z';

const metadata = (title: string, modified = BEFORE, more: Partial<DocumentMetadata> = {}): DocumentMetadata => ({
    title, folderId: 'f', timestamps: { created: BEFORE, modified }, excludeFromAI: false, ...more,
});

let storage: Map<string, string>;
let page: EventTarget;

beforeAll(async () => setTestDb(await createTestDatabase()));
afterAll(async () => { await closeTestDatabase(); });
beforeEach(async () => {
    await resetTestDatabase();
    storage = new Map();
    vi.stubGlobal('localStorage', {
        get length() { return storage.size; },
        key: (i: number) => [...storage.keys()][i] ?? null,
        getItem: (k: string) => storage.get(k) ?? null,
        setItem: (k: string, v: string) => void storage.set(k, v),
        removeItem: (k: string) => void storage.delete(k),
    });
    page = new EventTarget();
    vi.stubGlobal('window', page);
    vi.stubGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
    await upsertSearchIndex({ docId: DOC_ID, title: 'Old', plainTextContent: 'body', metadata: metadata('Old') });
    await upsertSyncRecord({ localId: DOC_ID, entityType: 'note', syncStatus: 'synced' });
});
afterEach(() => { vi.unstubAllGlobals(); });

/** Types `titles` over 'Old', then the page is unloaded before any write finishes. */
function typeAndUnload(...titles: string[]) {
    const saver = new TitleSaver(DOC_ID);
    for (const title of titles) saver.change(title, metadata('Old'), () => {});
    page.dispatchEvent(new Event('pagehide'));
}
const title = async () => (await getSearchIndexEntry(DOC_ID))!.title;
const syncStatus = async () => (await getSyncRecord(DOC_ID))!.syncStatus;

describe('restoreUnsavedTitles', () => {
    it('restores a title whose write never finished, and marks the note for the next push', async () => {
        typeAndUnload('New', 'Newer');
        expect(await title()).toBe('Old');
        // Set by another writer since: only the title is restored, not the page's metadata.
        await updateSearchIndexMetadata(DOC_ID, 'Old', metadata('Old', BEFORE, { isPinned: true }));

        await restoreUnsavedTitles();
        const entry = (await getSearchIndexEntry(DOC_ID))!;
        expect(entry.title).toBe('Newer');
        expect(entry.metadata).toMatchObject({ title: 'Newer', isPinned: true, timestamps: { created: BEFORE } });
        expect(entry.plainTextContent).toBe('body');
        expect(await syncStatus()).toBe('pending');
    });

    it('keeps the copy until a later boot finds the title in the database', async () => {
        typeAndUnload('New');
        await restoreUnsavedTitles();
        expect(storage.has(KEY)).toBe(true);
        await restoreUnsavedTitles();
        expect(storage.has(KEY)).toBe(false);
        expect(await title()).toBe('New');
    });

    it('drops a copy whose title reached the database, with nothing to push', async () => {
        typeAndUnload('New');
        await updateSearchIndexMetadata(DOC_ID, 'New', metadata('New'));
        await restoreUnsavedTitles();
        expect(storage.has(KEY)).toBe(false);
        expect(await syncStatus()).toBe('synced');
    });

    it('leaves a newer title from another device or tab', async () => {
        typeAndUnload('New');
        await updateSearchIndexMetadata(DOC_ID, 'Theirs', metadata('Theirs', LATER));
        await restoreUnsavedTitles();
        expect(await title()).toBe('Theirs');
        expect(storage.has(KEY)).toBe(false);
    });

    it('leaves a newer title that puts the old one back', async () => {
        typeAndUnload('New');
        await updateSearchIndexMetadata(DOC_ID, 'Old', metadata('Old', LATER));
        await restoreUnsavedTitles();
        expect(await title()).toBe('Old');
        expect(await syncStatus()).toBe('synced');
    });

    it('drops the copy of a deleted note, and skips one it cannot read', async () => {
        const missing = 'journal-unsaved-title:33333333-3333-3333-3333-333333333333';
        typeAndUnload('New');
        storage.set(missing, storage.get(KEY)!);
        storage.set('journal-unsaved-title:broken', btoa('not json'));
        vi.spyOn(console, 'error').mockImplementationOnce(() => {});
        await restoreUnsavedTitles();
        expect(storage.has(missing)).toBe(false);
        expect(await title()).toBe('New');
    });

    it('is emptied by the reset of the local data', () => {
        typeAndUnload('New');
        removeAllUnsavedCopies();
        expect(storage.size).toBe(0);
    });

    // Last: the discard lasts for the rest of the page (the module's lifetime).
    it('has nothing after signing out, and gets no new copy', () => {
        typeAndUnload('Private');
        expect(storage.has(KEY)).toBe(true);
        discardAllUnsavedEdits();
        expect(storage.size).toBe(0);
        page.dispatchEvent(new Event('pagehide'));
        expect(storage.size).toBe(0);
    });
});

// @vitest-environment happy-dom
/**
 * A saved search's note list (#1646): the real hook and SQL on an in-memory PGlite with the
 * `live` extension. Filters only: the list updates by itself. Free text: it runs when opened.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, afterEach, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { PGlite } from '@electric-sql/pglite';
import { live } from '@electric-sql/pglite/live';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { initializeSchema } from '@/lib/db/schema';

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
import { setTestDb } from './pgliteMock';
vi.mock('@/hooks/useSyncService', () => ({ useSyncService: () => ({}) }));
const search = vi.hoisted(() => ({ runs: vi.fn() }));
vi.mock('@/lib/db', async (importOriginal) => {
    const db = await importOriginal<typeof import('@/lib/db')>();
    return {
        ...db,
        advancedSearch: (...args: Parameters<typeof db.advancedSearch>) => {
            search.runs(args[0]);
            return db.advancedSearch(...args);
        },
    };
});

import { advancedSearch } from '@/lib/db';
import { useSavedSearchNotes } from '@/hooks/useSavedSearchNotes';
import { parseSearchQuery, toSearchFilters } from '@/lib/search/searchPlan';

const FOLDERS = [{ id: 'f-work', name: 'Work' }, { id: 'f-home', name: 'Home' }];
let db: PGlite;
let root: Root | undefined;
let list: ReturnType<typeof useSavedSearchNotes>;

const uuid = (n: number) => `80000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
async function put(n: number, title: string, body: string, extra: Record<string, unknown> = {}) {
    const metadata = {
        title, folderId: 'f-work', tags: [], archivalStatus: 0,
        timestamps: { created: '2026-01-01T00:00:00.000Z', modified: new Date(Date.UTC(2026, 0, 1, 0, n)).toISOString() },
        ...extra,
    };
    await db.query(
        `INSERT INTO search_index (doc_id, title, plain_text_content, metadata) VALUES ($1, $2, $3, $4)
         ON CONFLICT (doc_id) DO UPDATE SET title = $2, plain_text_content = $3, metadata = $4`,
        [uuid(n), title, body, JSON.stringify(metadata)],
    );
}

function Probe({ query, onRender }: { query?: string; onRender: (hook: typeof list) => void }) {
    onRender(useSavedSearchNotes(query === undefined ? undefined : { id: 's1', name: 'Mine', query }, FOLDERS));
    return null;
}
async function open(query?: string) {
    root ??= createRoot(document.createElement('div'));
    await act(async () => root!.render(createElement(Probe, { query, onRender: (hook) => { list = hook; } })));
}
const titles = () => list.notes.map((n) => n.title).sort();
/** Polls inside act, so the live query's emissions render. */
const expectTitles = (expected: string[]) =>
    vi.waitFor(async () => {
        await act(async () => { await new Promise((r) => setTimeout(r, 20)); });
        expect(list.isLoading).toBe(false);
        expect(titles()).toEqual(expected);
    }, { timeout: 10_000 });

beforeAll(async () => {
    (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    db = new PGlite({ extensions: { live, pg_trgm, unaccent } });
    await initializeSchema(db);
    setTestDb(db);
}, 60_000);
afterAll(() => db.close());
beforeEach(async () => {
    await db.exec('DELETE FROM search_index');
    search.runs.mockClear();
});
afterEach(async () => {
    await act(async () => root?.unmount());
    root = undefined;
});

describe('a saved search with only filters', () => {
    it('updates when a note starts to match, and when it stops', async () => {
        await put(1, 'Plan', '', { tags: ['work'] });
        await put(2, 'Lunch', '');
        await open('tag:work folder:work');
        await expectTitles(['Plan']);

        await put(2, 'Lunch', '', { tags: ['work'] });
        await expectTitles(['Lunch', 'Plan']);
        await put(1, 'Plan', '', { tags: ['work'], folderId: 'f-home' });
        await expectTitles(['Lunch']);
        expect(search.runs).not.toHaveBeenCalled();
    });
});

describe('a saved search with free text', () => {
    it('does not search again while a note is edited, and does when it is opened again', async () => {
        await put(1, 'Bread', 'rye flour');
        await put(2, 'Shopping', 'milk');
        await open('flour');
        await expectTitles(['Bread']);
        expect(search.runs).toHaveBeenCalledTimes(1);

        // The edit shows (a new title) but the note that now matches waits for the next open.
        await put(2, 'Shopping', 'milk and flour');
        await put(1, 'Rye bread', 'rye flour, water');
        await expectTitles(['Rye bread']);
        expect(search.runs).toHaveBeenCalledTimes(1);

        await act(async () => list.refresh());
        await expectTitles(['Rye bread', 'Shopping']);
        expect(search.runs).toHaveBeenCalledTimes(2);

        await open(undefined);
        await open('flour');
        await vi.waitFor(() => expect(search.runs).toHaveBeenCalledTimes(3));
    });

    it('drops a note that goes to Trash', async () => {
        await put(1, 'Bread', 'rye flour');
        await open('flour');
        await expectTitles(['Bread']);
        await put(1, 'Bread', 'rye flour', { archivalStatus: 2 });
        await expectTitles([]);
    });
});

describe('locked, archived and trashed notes', () => {
    it.each([
        ['tag:work', ['Budget', 'Open']],
        ['secret', ['Open']],
        ['budget', ['Budget']],
        ['budget tag:work', ['Budget']],
    ])('a locked or hidden note shows for "%s" only where the normal search shows it', async (query, expected) => {
        await put(1, 'Open', 'a secret', { tags: ['work'] });
        await put(2, 'Budget', 'the secret text', { tags: ['work'], locked: true });
        await put(3, 'Archived', 'an old secret', { tags: ['work'], archivalStatus: 1 });
        await put(4, 'Trashed', 'a deleted secret', { tags: ['work'], archivalStatus: 2 });

        const { text, tokens } = parseSearchQuery(query);
        const filters = tokens.length ? toSearchFilters(tokens, new Map()) : undefined;
        const normal = (await advancedSearch(text, { filters })).map((r) => r.title).sort();
        expect(normal).toEqual(expected);

        await open(query);
        await expectTitles(normal);
        const locked = list.notes.find((n) => n.title === 'Budget');
        if (locked) expect(locked.preview).toBe('');
    });
});

import { getDatabase } from '../pglite';
import type { SavedSearch } from '@/types';
import { resolveSyncErrorsForEntity } from './syncErrors';

/** A row with its sync state. `deleted` rows wait for the remote delete. */
export interface SavedSearchRow extends SavedSearch {
    modified: number;
    deleted: boolean;
    pending: boolean;
    file_id: string | null;
    version_tag: string | null;
}

export const SAVED_SEARCHES_SQL = 'SELECT id, name, query FROM saved_searches WHERE NOT deleted ORDER BY lower(name), id';

export async function createSavedSearch({ id, name, query }: SavedSearch): Promise<void> {
    const db = await getDatabase();
    await db.query('INSERT INTO saved_searches (id, name, query, modified) VALUES ($1, $2, $3, $4)', [id, name, query, Date.now()]);
}

/**
 * `modified` always moves forward, so a change made after a pull wins even if this device's clock is behind.
 * A change is new content to send, so it goes up even if sync had stopped retrying the old one.
 */
export async function updateSavedSearch(id: string, change: Partial<Omit<SavedSearch, 'id'>>): Promise<void> {
    const db = await getDatabase();
    await db.query(
        `UPDATE saved_searches
         SET name = COALESCE($2, name), query = COALESCE($3, query), modified = GREATEST($4, modified + 1), pending = TRUE
         WHERE id = $1`,
        [id, change.name ?? null, change.query ?? null, Date.now()]
    );
    await resolveSyncErrorsForEntity(id);
}

/** Hides it here; the next sync deletes its file, then the row. */
export async function deleteSavedSearch(id: string): Promise<void> {
    const db = await getDatabase();
    await db.query('UPDATE saved_searches SET deleted = TRUE, pending = TRUE WHERE id = $1', [id]);
    await resolveSyncErrorsForEntity(id);
}

export async function getSavedSearchRows(): Promise<SavedSearchRow[]> {
    const db = await getDatabase();
    return (await db.query<SavedSearchRow>('SELECT * FROM saved_searches')).rows;
}

/** Stores a file's content, unless a newer change or a delete made here still has to go up. */
export async function applyRemoteSavedSearch(search: SavedSearch & { modified: number }, fileId: string, versionTag: string): Promise<void> {
    const db = await getDatabase();
    await db.query(
        `INSERT INTO saved_searches AS s (id, name, query, modified, pending) VALUES ($1, $2, $3, $4, FALSE)
         ON CONFLICT (id) DO UPDATE
         SET name = EXCLUDED.name, query = EXCLUDED.query, modified = EXCLUDED.modified, pending = FALSE
         WHERE NOT s.deleted AND NOT (s.pending AND s.modified > EXCLUDED.modified)`,
        [search.id, search.name, search.query, search.modified]
    );
    await setSavedSearchFile(search.id, fileId, versionTag);
}

export async function setSavedSearchFile(id: string, fileId: string, versionTag: string): Promise<void> {
    const db = await getDatabase();
    await db.query('UPDATE saved_searches SET file_id = $2, version_tag = $3 WHERE id = $1', [id, fileId, versionTag]);
}

/** After a push of the change made at `modified`; one made during the push stays pending. */
export async function markSavedSearchPushed(id: string, fileId: string, versionTag: string, modified: number): Promise<void> {
    const db = await getDatabase();
    await db.query(
        'UPDATE saved_searches SET file_id = $2, version_tag = $3, pending = deleted OR modified <> $4 WHERE id = $1',
        [id, fileId, versionTag, modified]
    );
}

export async function removeSavedSearch(id: string): Promise<void> {
    const db = await getDatabase();
    await db.query('DELETE FROM saved_searches WHERE id = $1', [id]);
    await resolveSyncErrorsForEntity(id);
}

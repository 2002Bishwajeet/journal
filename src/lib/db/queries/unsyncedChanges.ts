import type { PGliteInterface } from '@electric-sql/pglite';

/**
 * Changes in `db` that no sync has sent, the ones sync stopped retrying included: notes and
 * folders not synced or without a sync record yet, images not uploaded, and saved searches. Each is a
 * digest that any further edit changes; a folder's edit doesn't raise its dirty_generation. Takes the
 * database, as the boot reads one it is about to leave (#1362, #1731).
 */
export async function listUnsyncedChanges(db: PGliteInterface): Promise<string[]> {
    const { rows } = await db.query<{ change: string }>(
        `SELECT md5(ROW(r.*, s.title, s.plain_text_content, s.metadata, f.name, f.is_public, f.locked)::text) AS change
         FROM (SELECT entity_type, local_id, sync_status, dirty_generation FROM sync_records WHERE entity_type IN ('note', 'folder') AND sync_status <> 'synced'
               UNION ALL
               SELECT 'note', doc_id, 'pending', 0 FROM search_index n WHERE NOT EXISTS (SELECT 1 FROM sync_records WHERE local_id = n.doc_id)
               UNION ALL
               SELECT 'folder', id, 'pending', 0 FROM folders n WHERE NOT EXISTS (SELECT 1 FROM sync_records WHERE local_id = n.id)) r
         LEFT JOIN search_index s ON s.doc_id = r.local_id
         LEFT JOIN folders f ON f.id = r.local_id
         UNION ALL
         SELECT md5(ROW('image', id)::text) FROM pending_image_uploads WHERE status NOT IN ('synced', 'discarded')
         UNION ALL
         SELECT md5(ROW('search', id, modified, deleted)::text) FROM saved_searches WHERE pending`
    );
    return rows.map(({ change }) => change);
}

/** How many unsynced changes `db` has, without the `known` ones. */
export async function countUnsyncedChanges(db: PGliteInterface, known: string[] = []): Promise<number> {
    const ignored = new Set(known);
    return (await listUnsyncedChanges(db)).filter((change) => !ignored.has(change)).length;
}

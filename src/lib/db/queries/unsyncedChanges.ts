import type { PGliteInterface } from '@electric-sql/pglite';

/**
 * Changes in `db` that no sync has sent, the ones sync stopped retrying included: notes and
 * folders not synced or without a sync record yet, images not uploaded, and saved searches. Takes the
 * database, as the boot counts one it is about to leave (#1362, #1731).
 */
export async function countUnsyncedChanges(db: PGliteInterface): Promise<number> {
    const result = await db.query<{ unsynced: number }>(
        `SELECT (SELECT COUNT(*)::int FROM sync_records WHERE entity_type IN ('note', 'folder') AND sync_status <> 'synced')
              + (SELECT COUNT(*)::int FROM search_index s WHERE NOT EXISTS (SELECT 1 FROM sync_records r WHERE r.local_id = s.doc_id))
              + (SELECT COUNT(*)::int FROM folders f WHERE NOT EXISTS (SELECT 1 FROM sync_records r WHERE r.local_id = f.id))
              + (SELECT COUNT(*)::int FROM pending_image_uploads WHERE status NOT IN ('synced', 'discarded'))
              + (SELECT COUNT(*)::int FROM saved_searches WHERE pending) AS unsynced`
    );
    return result.rows[0]?.unsynced ?? 0;
}

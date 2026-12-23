import * as Y from 'yjs';
import { getDatabase } from '../pglite';
import { updateSyncStatus } from './syncRecords';
import type { SearchIndexEntry, DocumentMetadata, SnapshotMeta } from '@/types';

// Document Updates (Yjs blobs)
export async function saveDocumentUpdate(docId: string, updateBlob: Uint8Array): Promise<void> {
    const db = await getDatabase();
    await db.query(
        'INSERT INTO document_updates (doc_id, update_blob) VALUES ($1, $2)',
        [docId, updateBlob]
    );
}

export async function getDocumentUpdates(docId: string): Promise<Uint8Array[]> {
    const db = await getDatabase();
    const result = await db.query<{ update_blob: Uint8Array }>(
        'SELECT update_blob FROM document_updates WHERE doc_id = $1 ORDER BY created_at ASC',
        [docId]
    );
    return result.rows.map(row => row.update_blob);
}

export async function deleteDocumentUpdates(docId: string): Promise<void> {
    const db = await getDatabase();
    await db.query('DELETE FROM document_updates WHERE doc_id = $1', [docId]);
}

// Atomically replace all of a doc's updates with a single compacted blob. The
// delete and insert run in ONE statement (a data-modifying CTE), so a crash or
// error between them can never leave the note with zero rows — the note's local
// history survives intact. Replaces the old non-atomic delete→save pairs.
// The stored rows are merged into the blob and only those rows are deleted, so
// an update another tab saved after the caller built `blob` is never lost (#264).
export async function replaceDocumentUpdates(docId: string, blob: Uint8Array): Promise<void> {
    const db = await getDatabase();
    const stored = await db.query<{ id: number; update_blob: Uint8Array }>(
        'SELECT id, update_blob FROM document_updates WHERE doc_id = $1',
        [docId]
    );
    const merged = new Y.Doc();
    for (const row of stored.rows) Y.applyUpdate(merged, row.update_blob);
    Y.applyUpdate(merged, blob);
    await db.query(
        `WITH del AS (DELETE FROM document_updates WHERE doc_id = $1 AND id = ANY($3::int[]))
         INSERT INTO document_updates (doc_id, update_blob) VALUES ($1, $2)`,
        [docId, Y.encodeStateAsUpdate(merged), stored.rows.map(row => row.id)]
    );
    merged.destroy();
}

// Version history snapshots (local only, never synced)
export async function saveSnapshot(
    docId: string,
    snap: { stateBlob: Uint8Array; stateVector: Uint8Array; preview: string; wordCount: number }
): Promise<void> {
    const db = await getDatabase();
    await db.query(
        `INSERT INTO document_snapshots (doc_id, state_blob, state_vector, preview, word_count)
         VALUES ($1, $2, $3, $4, $5)`,
        [docId, snap.stateBlob, snap.stateVector, snap.preview, snap.wordCount]
    );
}

export async function getSnapshots(docId: string): Promise<SnapshotMeta[]> {
    const db = await getDatabase();
    const result = await db.query<{ id: number; preview: string; word_count: number; created_at: Date; bytes: number }>(
        `SELECT id, preview, word_count, created_at, octet_length(state_blob) + octet_length(state_vector) AS bytes
         FROM document_snapshots WHERE doc_id = $1 ORDER BY created_at DESC, id DESC`,
        [docId]
    );
    return result.rows.map(row => ({
        id: row.id,
        preview: row.preview,
        wordCount: row.word_count,
        createdAt: row.created_at,
        bytes: row.bytes,
    }));
}

/** Every note that has snapshots, and whether it is in Trash, for the daily prune pass (#1054, #1070). */
export async function getSnapshotDocIds(): Promise<{ docId: string; trashed: boolean }[]> {
    const db = await getDatabase();
    const result = await db.query<{ doc_id: string; trashed: boolean }>(
        `SELECT DISTINCT s.doc_id, COALESCE((i.metadata->>'archivalStatus')::int, 0) = 2 AS trashed
         FROM document_snapshots s LEFT JOIN search_index i ON i.doc_id = s.doc_id`
    );
    return result.rows.map(row => ({ docId: row.doc_id, trashed: row.trashed }));
}

export async function getLatestSnapshotVector(
    docId: string
): Promise<{ createdAt: Date; stateVector: Uint8Array } | null> {
    const db = await getDatabase();
    const result = await db.query<{ created_at: Date; state_vector: Uint8Array }>(
        `SELECT created_at, state_vector FROM document_snapshots
         WHERE doc_id = $1 ORDER BY created_at DESC, id DESC LIMIT 1`,
        [docId]
    );
    const row = result.rows[0];
    return row ? { createdAt: row.created_at, stateVector: row.state_vector } : null;
}

export async function getSnapshotBlob(id: number): Promise<Uint8Array | null> {
    const db = await getDatabase();
    const result = await db.query<{ state_blob: Uint8Array }>(
        'SELECT state_blob FROM document_snapshots WHERE id = $1',
        [id]
    );
    return result.rows[0]?.state_blob ?? null;
}

/** Drops a note's whole version history, once it is in Trash (#1070). */
export async function deleteNoteSnapshots(docId: string): Promise<void> {
    const db = await getDatabase();
    await db.query('DELETE FROM document_snapshots WHERE doc_id = $1', [docId]);
}

export async function deleteSnapshots(ids: number[]): Promise<void> {
    if (ids.length === 0) return;
    const db = await getDatabase();
    await db.query('DELETE FROM document_snapshots WHERE id = ANY($1::int[])', [ids]);
}

// Search Index
export async function upsertSearchIndex(entry: SearchIndexEntry): Promise<void> {
    const db = await getDatabase();

    try {
        // Try the full insert with search_vector (for databases with FTS enabled)
        await db.query(
            `INSERT INTO search_index (doc_id, title, plain_text_content, metadata, search_vector, vector_version, updated_at)
         VALUES ($1, $2, $3, $4, journal_search_vector($2, $3, $4::jsonb->'tags'), 2, CURRENT_TIMESTAMP)
         ON CONFLICT (doc_id) DO UPDATE SET
           title = EXCLUDED.title,
           plain_text_content = EXCLUDED.plain_text_content,
           metadata = EXCLUDED.metadata,
           search_vector = EXCLUDED.search_vector,
           vector_version = 2,
           updated_at = CURRENT_TIMESTAMP`,
            [entry.docId, entry.title, entry.plainTextContent, JSON.stringify(entry.metadata)]
        );
    } catch (error) {
        // Fallback: insert without search_vector for legacy databases
        // This can happen if migration hasn't run yet
        console.warn('[upsertSearchIndex] Falling back to basic insert (search_vector column may not exist yet):', error);
        await db.query(
            `INSERT INTO search_index (doc_id, title, plain_text_content, metadata, updated_at)
         VALUES ($1, $2, $3, $4, CURRENT_TIMESTAMP)
         ON CONFLICT (doc_id) DO UPDATE SET
           title = EXCLUDED.title,
           plain_text_content = EXCLUDED.plain_text_content,
           metadata = EXCLUDED.metadata,
           updated_at = CURRENT_TIMESTAMP`,
            [entry.docId, entry.title, entry.plainTextContent, JSON.stringify(entry.metadata)]
        );
    }
}

/**
 * Update only metadata fields in search_index — does NOT touch plain_text_content.
 * Use this for metadata-only mutations (title change, pin toggle, etc.)
 * to avoid overwriting full content with a truncated preview.
 */
export async function updateSearchIndexMetadata(
    docId: string,
    title: string,
    metadata: DocumentMetadata,
): Promise<void> {
    const db = await getDatabase();
    // Two keys are not owned by metadata-only writers, so a stale snapshot must not
    // drop them (jsonb overlays on top of the incoming payload):
    //  - `linkedNoteIds` is editor-owned (written only by the content-save path);
    //    the row's value always wins.
    //  - `isPublic` mirrors the remote ACL. Dropping it silently re-encrypts the note
    //    and revokes the public share on the next push (#79), so it survives only when
    //    the writer omitted the key entirely — an explicit value (incl. false) wins.
    //  - `feedPostId` is never cleared on purpose: written from a snapshot read before
    //    Publish saved it, the next Update on feed published a second post (#1414).
    //  - `locked` (#1427): a stale snapshot must never unlock a note. Only an explicit
    //    `locked: false` (Remove lock) clears it.
    await db.query(
        `UPDATE search_index
         SET title = $2,
             metadata = $3::jsonb
               || (CASE WHEN metadata ? 'linkedNoteIds'
                        THEN jsonb_build_object('linkedNoteIds', metadata->'linkedNoteIds')
                        ELSE '{}'::jsonb END)
               || (CASE WHEN metadata ? 'isPublic' AND NOT ($3::jsonb ? 'isPublic')
                        THEN jsonb_build_object('isPublic', metadata->'isPublic')
                        ELSE '{}'::jsonb END)
               || (CASE WHEN metadata ? 'feedPostId' AND NOT ($3::jsonb ? 'feedPostId')
                        THEN jsonb_build_object('feedPostId', metadata->'feedPostId')
                        ELSE '{}'::jsonb END)
               || (CASE WHEN metadata ? 'locked' AND NOT ($3::jsonb ? 'locked')
                        THEN jsonb_build_object('locked', metadata->'locked')
                        ELSE '{}'::jsonb END),
             search_vector = journal_search_vector($2, plain_text_content, $3::jsonb->'tags'),
             vector_version = 2,
             updated_at = CURRENT_TIMESTAMP
         WHERE doc_id = $1`,
        [docId, title, JSON.stringify(metadata)]
    );
}

/**
 * Gives a note the title its page copied on unload (#1691) and marks it pending, in one step.
 * False when the row has that title already, or one the copy doesn't replace, or was changed
 * after `at` (another tab or device can have put an old title back).
 */
export async function restoreTitle(docId: string, title: string, from: string[], at: string): Promise<boolean> {
    const db = await getDatabase();
    return db.transaction(async (tx) => {
        const { rows } = await tx.query(
            `UPDATE search_index
             SET title = $2,
                 metadata = metadata || jsonb_build_object(
                     'title', $2::text,
                     'timestamps', COALESCE(metadata->'timestamps', '{}'::jsonb) || jsonb_build_object('modified', $4::text)),
                 search_vector = journal_search_vector($2, plain_text_content, metadata->'tags'),
                 vector_version = 2,
                 updated_at = CURRENT_TIMESTAMP
             WHERE doc_id = $1 AND title <> $2 AND title = ANY($3::text[])
               AND COALESCE((metadata->'timestamps'->>'modified')::timestamptz <= $4::timestamptz, TRUE)
             RETURNING doc_id`,
            [docId, title, from, at]
        );
        if (rows.length > 0) await updateSyncStatus(docId, 'pending', tx);
        return rows.length > 0;
    });
}

/**
 * The editor's content save: writes the preview text and the editor-owned metadata keys
 * (`linkedNoteIds`, `lastEditedBy`, `timestamps.modified`) onto the row, keeping its title
 * and every other metadata key. The editor's own metadata snapshot can be older than a
 * title or flag write still on its way through the live query, and writing that snapshot
 * back reverted the title (#686).
 */
export async function updateSearchIndexContent(
    docId: string,
    plainTextContent: string,
    edit: { linkedNoteIds: string[]; lastEditedBy?: string; modified: string },
): Promise<void> {
    const db = await getDatabase();
    const { modified, ...keys } = edit;
    await db.query(
        `UPDATE search_index
         SET plain_text_content = $2,
             metadata = jsonb_set((metadata - 'lastEditedBy') || $3::jsonb, '{timestamps,modified}', to_jsonb($4::text)),
             search_vector = journal_search_vector(title, $2, metadata->'tags'),
             vector_version = 2,
             updated_at = CURRENT_TIMESTAMP
         WHERE doc_id = $1`,
        [docId, plainTextContent, JSON.stringify(keys), modified]
    );
}

export async function getSearchIndexEntry(docId: string): Promise<SearchIndexEntry | null> {
    const db = await getDatabase();
    const result = await db.query<{
        doc_id: string;
        title: string;
        plain_text_content: string;
        metadata: DocumentMetadata;
    }>(
        'SELECT doc_id, title, plain_text_content, metadata FROM search_index WHERE doc_id = $1',
        [docId]
    );
    if (result.rows.length === 0) return null;
    const row = result.rows[0];
    return {
        docId: row.doc_id,
        title: row.title,
        plainTextContent: row.plain_text_content,
        metadata: row.metadata,
    };
}

export async function getAllDocuments(): Promise<SearchIndexEntry[]> {
    const db = await getDatabase();
    const result = await db.query<{
        doc_id: string;
        title: string;
        plain_text_content: string;
        metadata: DocumentMetadata;
    }>(
        `SELECT doc_id, title, plain_text_content, metadata FROM search_index 
     ORDER BY (metadata->'timestamps'->>'modified')::timestamp DESC NULLS LAST`
    );
    return result.rows.map(row => ({
        docId: row.doc_id,
        title: row.title,
        plainTextContent: row.plain_text_content,
        metadata: row.metadata,
    }));
}

export async function deleteSearchIndexEntry(docId: string): Promise<void> {
    const db = await getDatabase();
    await db.query('DELETE FROM search_index WHERE doc_id = $1', [docId]);
}

/**
 * Update only the archivalStatus on a note's local metadata (0 active, 2 trashed),
 * preserving every other metadata field.
 */
export async function setNoteArchivalStatusLocal(docId: string, status: number): Promise<void> {
    const db = await getDatabase();
    await db.query(
        `UPDATE search_index
         SET metadata = jsonb_set(metadata, '{archivalStatus}', to_jsonb($2::int)),
             updated_at = CURRENT_TIMESTAMP
         WHERE doc_id = $1`,
        [docId, status]
    );
}

/** Set a note's folderId locally, preserving every other metadata field. */
export async function setNoteFolderLocal(docId: string, folderId: string, expectedFolderId: string): Promise<void> {
    const db = await getDatabase();
    // Only if the folder is still expectedFolderId, so a concurrent local move wins
    await db.query(
        `UPDATE search_index
         SET metadata = jsonb_set(metadata, '{folderId}', to_jsonb($2::text)),
             updated_at = CURRENT_TIMESTAMP
         WHERE doc_id = $1 AND metadata->>'folderId' = $3`,
        [docId, folderId, expectedFolderId]
    );
}

/** Puts the server's feed post id on a note that has none here (#1414), so the next push keeps it. */
export async function setFeedPostIdLocal(docId: string, feedPostId: string): Promise<void> {
    const db = await getDatabase();
    await db.query(
        `UPDATE search_index
         SET metadata = metadata || jsonb_build_object('feedPostId', $2::text),
             updated_at = CURRENT_TIMESTAMP
         WHERE doc_id = $1 AND NOT metadata ? 'feedPostId'`,
        [docId, feedPostId]
    );
}

/** Whether any note exists locally, trashed and archived ones included. */
export async function hasAnyNote(): Promise<boolean> {
    const db = await getDatabase();
    const result = await db.query<{ found: boolean }>('SELECT EXISTS (SELECT 1 FROM search_index) AS found');
    return result.rows[0].found;
}

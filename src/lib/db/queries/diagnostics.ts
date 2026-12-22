import { getDatabase } from '../pglite';

// ============================================
// Settings → Diagnostics (#800)
// ============================================

export type PendingItemKind = 'note' | 'folder' | 'image' | 'search';
export type PendingItemStatus = 'pending' | 'retrying' | 'failed';

export interface PendingItemError {
    message: string;
    code: string | null;
    operation: string;
    /** When this run of failures began. */
    since: string;
}

export interface PendingSyncItem {
    id: string;
    kind: PendingItemKind;
    status: PendingItemStatus;
    /** A note, folder or saved search deleted here whose delete has not reached the server. */
    isDelete: boolean;
    /** Its title or name; for an image, the title of the note it belongs to. Null when unknown. */
    title: string | null;
    /** The note to open when the row is tapped (the image's note for an image). */
    noteId: string | null;
    folderId: string | null;
    contentType: string | null;
    lastSyncedAt: string | null;
    retryCount: number;
    nextRetryAt: string | null;
    error: PendingItemError | null;
    /** An image whose bytes already reached the server (only linking it into the note failed). */
    uploaded: boolean;
}

type Timestamp = string | Date | null;

const toIso = (value: Timestamp): string | null => (value ? new Date(value).toISOString() : null);

/**
 * `retrying` while an automatic retry is scheduled, `failed` once it errored with
 * none scheduled (or the upload was given up on), `pending` before any failure.
 */
export function derivePendingStatus(
    input: { givenUp: boolean; hasError: boolean; retryCount: number; nextRetryAt: string | null },
    now = Date.now(),
): PendingItemStatus {
    if (input.givenUp) return 'failed';
    const waiting = input.nextRetryAt !== null && new Date(input.nextRetryAt).getTime() > now;
    if (waiting) return 'retrying';
    return input.hasError || input.retryCount > 0 ? 'failed' : 'pending';
}

interface ErrorColumns {
    error_permanent: boolean | null;
    error_message: string | null;
    error_code: string | null;
    error_operation: string | null;
    error_since: Timestamp;
}

// The newest unresolved sync_errors row of an entity (at most one per operation).
const LATEST_ERROR_JOIN = `
    LEFT JOIN LATERAL (
        SELECT permanent AS error_permanent, error_message, error_code, operation AS error_operation, created_at AS error_since,
               retry_count AS error_retry_count, next_retry_at AS error_next_retry_at
        FROM sync_errors
        WHERE entity_id = ENTITY_ID AND resolved_at IS NULL
        ORDER BY id DESC LIMIT 1
    ) e ON TRUE`;

function errorOf(row: ErrorColumns): PendingItemError | null {
    if (row.error_message === null) return null;
    return {
        message: row.error_message,
        code: row.error_code,
        operation: row.error_operation ?? 'push',
        since: toIso(row.error_since) ?? new Date(0).toISOString(),
    };
}

/**
 * Everything the sync badge counts, with the story behind each item: notes, folders
 * (sync_records) and saved searches with a pending change or delete, and images still
 * waiting to upload (pending_image_uploads), each joined to its newest
 * unresolved sync_errors row. Images last, newest failures on top.
 */
export async function getPendingSyncItems(now = Date.now()): Promise<PendingSyncItem[]> {
    const db = await getDatabase();

    const records = await db.query<
        ErrorColumns & {
            id: string;
            kind: 'note' | 'folder' | 'search';
            sync_status: string;
            last_synced_at: Timestamp;
            title: string | null;
            folder_id: string | null;
            error_retry_count: number | null;
            error_next_retry_at: Timestamp;
        }
    >(
        `SELECT r.local_id AS id, r.entity_type AS kind, r.sync_status, r.last_synced_at,
                COALESCE(r.search_name, s.title, f.name) AS title,
                CASE WHEN r.entity_type = 'note' THEN s.metadata->>'folderId' END AS folder_id,
                e.error_permanent, e.error_message, e.error_code, e.error_operation, e.error_since,
                e.error_retry_count, e.error_next_retry_at
         FROM (
             SELECT local_id, entity_type, sync_status, last_synced_at, NULL AS search_name FROM sync_records
             WHERE entity_type IN ('note', 'folder') AND sync_status IN ('pending', 'pending_delete')
             UNION ALL
             SELECT id, 'search', CASE WHEN deleted THEN 'pending_delete' ELSE 'pending' END, NULL, name FROM saved_searches
             WHERE pending
         ) r
         LEFT JOIN search_index s ON r.entity_type = 'note' AND s.doc_id = r.local_id
         LEFT JOIN folders f ON r.entity_type = 'folder' AND f.id = r.local_id
         ${LATEST_ERROR_JOIN.replace('ENTITY_ID', 'r.local_id')}
         ORDER BY e.error_since DESC NULLS LAST, r.local_id`,
    );

    const images = await db.query<
        ErrorColumns & {
            id: string;
            note_doc_id: string;
            content_type: string;
            status: string;
            uploaded: boolean;
            retry_count: number | null;
            next_retry_at: Timestamp;
            note_title: string | null;
            folder_id: string | null;
        }
    >(
        `SELECT u.id, u.note_doc_id, u.content_type, u.status, u.payload_key IS NOT NULL AS uploaded,
                u.retry_count, u.next_retry_at, s.title AS note_title, s.metadata->>'folderId' AS folder_id,
                e.error_permanent, e.error_message, e.error_code, e.error_operation, e.error_since
         FROM pending_image_uploads u
         LEFT JOIN search_index s ON s.doc_id = u.note_doc_id
         ${LATEST_ERROR_JOIN.replace('ENTITY_ID', 'u.id')}
         WHERE u.status NOT IN ('synced', 'discarded')
         ORDER BY u.created_at`,
    );

    const recordItems = records.rows.map((row): PendingSyncItem => {
        const error = errorOf(row);
        const nextRetryAt = toIso(row.error_next_retry_at);
        const retryCount = row.error_retry_count ?? 0;
        return {
            id: row.id,
            kind: row.kind,
            status: derivePendingStatus({ givenUp: row.error_permanent === true, hasError: error !== null, retryCount, nextRetryAt }, now),
            isDelete: row.sync_status === 'pending_delete',
            title: row.title,
            noteId: row.kind === 'note' && row.title !== null ? row.id : null,
            folderId: row.folder_id,
            contentType: null,
            lastSyncedAt: toIso(row.last_synced_at),
            retryCount,
            nextRetryAt,
            error,
            uploaded: false,
        };
    });

    const imageItems = images.rows.map((row): PendingSyncItem => {
        const error = errorOf(row);
        const nextRetryAt = toIso(row.next_retry_at);
        const retryCount = row.retry_count ?? 0;
        return {
            id: row.id,
            kind: 'image',
            status: derivePendingStatus(
                { givenUp: row.status === 'failed_permanent', hasError: error !== null, retryCount, nextRetryAt },
                now,
            ),
            isDelete: false,
            title: row.note_title,
            noteId: row.note_title !== null ? row.note_doc_id : null,
            folderId: row.folder_id,
            contentType: row.content_type,
            lastSyncedAt: null,
            retryCount,
            nextRetryAt,
            error,
            uploaded: row.uploaded,
        };
    });

    return [...recordItems, ...imageItems];
}

/**
 * Make failed items due now so the next sync pass tries them instead of skipping
 * them for backoff or a permanent error: all of them, or just `entityId`. An image
 * given up on goes back in the queue with a fresh attempt budget.
 */
export async function clearRetryBackoff(entityId?: string): Promise<void> {
    const db = await getDatabase();
    const params = entityId ? [entityId] : [];
    const only = (column: string) => (entityId ? `AND ${column} = $1` : '');
    await db.query(`UPDATE sync_errors SET next_retry_at = NULL, permanent = FALSE WHERE resolved_at IS NULL ${only('entity_id')}`, params);
    await db.query(
        `UPDATE pending_image_uploads SET next_retry_at = NULL,
                retry_count = CASE WHEN status = 'failed_permanent' THEN 0 ELSE retry_count END,
                status = CASE WHEN status = 'failed_permanent' THEN 'pending' ELSE status END
         WHERE status NOT IN ('synced', 'discarded') ${only('id')}`,
        params,
    );
}

export interface DatabaseInfo {
    /** e.g. "PostgreSQL 17.5" */
    engine: string;
    sizeBytes: number | null;
}

export async function getDatabaseInfo(): Promise<DatabaseInfo> {
    const db = await getDatabase();
    const result = await db.query<{ version: string; size: string | number | bigint | null }>(
        `SELECT version() AS version, pg_database_size(current_database()) AS size`,
    );
    const row = result.rows[0];
    const size = Number(row?.size ?? NaN);
    return {
        engine: row?.version.match(/PostgreSQL [\d.]+/)?.[0] ?? 'PostgreSQL',
        sizeBytes: Number.isFinite(size) ? size : null,
    };
}

/** The tables the breakdown names; every other user table is summed into "other". */
const BREAKDOWN_TABLES = [
    'document_updates',
    'document_snapshots',
    'search_index',
    'pending_image_uploads',
    'sync_records',
] as const;

export interface DatabaseBreakdown {
    /** Each table with its indexes and TOAST, in `BREAKDOWN_TABLES` order, then `other`. */
    tables: { name: string; bytes: number }[];
    noteCount: number;
    snapshotCount: number;
    /** Stored bytes per note across document_updates + document_snapshots + search_index; null with no notes. */
    avgBytesPerNote: number | null;
    p95BytesPerNote: number | null;
}

type Numeric = string | number | bigint | null;

/**
 * Where the bytes of the local database go (#1053). Scans every note's rows, so call it
 * only when Diagnostics opens, never at app start.
 */
export async function getDatabaseBreakdown(): Promise<DatabaseBreakdown> {
    const db = await getDatabase();
    const sizes = await db.query<{ name: string; bytes: Numeric }>(
        `SELECT c.relname AS name, pg_total_relation_size(c.oid) AS bytes
         FROM pg_class c JOIN pg_namespace n ON n.oid = c.relnamespace
         WHERE c.relkind = 'r' AND n.nspname = 'public'`,
    );
    const bytesOf = new Map(sizes.rows.map((row) => [row.name, Number(row.bytes)]));
    const named = new Set<string>(BREAKDOWN_TABLES);
    const other = [...bytesOf].filter(([name]) => !named.has(name)).reduce((sum, [, bytes]) => sum + bytes, 0);

    const stats = await db.query<{ notes: Numeric; snapshots: Numeric; avg: Numeric; p95: Numeric }>(
        `WITH updates AS (
             SELECT doc_id, SUM(octet_length(update_blob)) AS bytes FROM document_updates GROUP BY doc_id
         ), snaps AS (
             SELECT doc_id, SUM(octet_length(state_blob) + octet_length(state_vector)) AS bytes
             FROM document_snapshots GROUP BY doc_id
         ), per_note AS (
             SELECT pg_column_size(s.*) + COALESCE(u.bytes, 0) + COALESCE(n.bytes, 0) AS bytes
             FROM search_index s
             LEFT JOIN updates u ON u.doc_id = s.doc_id
             LEFT JOIN snaps n ON n.doc_id = s.doc_id
         )
         SELECT COUNT(*) AS notes, (SELECT COUNT(*) FROM document_snapshots) AS snapshots,
                AVG(bytes) AS avg, percentile_cont(0.95) WITHIN GROUP (ORDER BY bytes) AS p95
         FROM per_note`,
    );
    const row = stats.rows[0];
    const rounded = (value: Numeric | undefined) => (value === null || value === undefined ? null : Math.round(Number(value)));
    return {
        tables: [...BREAKDOWN_TABLES.map((name) => ({ name, bytes: bytesOf.get(name) ?? 0 })), { name: 'other', bytes: other }],
        noteCount: Number(row?.notes ?? 0),
        snapshotCount: Number(row?.snapshots ?? 0),
        avgBytesPerNote: rounded(row?.avg),
        p95BytesPerNote: rounded(row?.p95),
    };
}

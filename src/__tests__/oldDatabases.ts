/** Old databases for the move's tests, written by the real retired engines. */
import type { PGliteInterface } from '@electric-sql/pglite';
import { PGlite as PGliteV3 } from 'pglite-v3';
import { PGlite as PGliteV4 } from 'pglite-v4';
import { PGlite as PGliteV5, IdbFs as IdbFsV5 } from 'pglite-v5';
import { pg_trgm } from 'pglite-v5/contrib/pg_trgm';
import { unaccent } from 'pglite-v5/contrib/unaccent';
import { live } from 'pglite-v5/live';
import { EncryptedFs, IndexedDbBackend } from 'pglite-cipher';
import { initializeSchema, TRIGRAM_SEARCH_SQL } from '@/lib/db/schema';

export const NOTE = '11111111-1111-4111-8111-111111111111';
const FOLDER = '22222222-2222-4222-8222-222222222222';
/** In a note's text, for the search for plain text on disk. */
export const SECRET = 'marker-1731-only-in-plaintext';

// Text that breaks a dump that is split or cleaned without reading its quotes.
export const HARD_TEXT = `${SECRET}\n\\restrict me; it's "quoted"\n\\unrestrict\n;\n-- no comment\n$$ $fn$ '' \\' é 日本 🐘\r\n\ttab`;

const q = (text: string) => `'${text.replaceAll("'", "''")}'`;

/** A row or more in every table: a synced note, one that never synced, its history, and app state. */
export const SEED_SQL = `
  INSERT INTO folders (id, name) VALUES ('${FOLDER}', 'Travel; "plans"');
  INSERT INTO document_updates (doc_id, update_blob) SELECT '${NOTE}', decode(repeat('00ff5c27', n), 'hex') FROM generate_series(1, 40) n;
  INSERT INTO document_updates (doc_id, update_blob) VALUES ('${NOTE}', '');
  INSERT INTO search_index (doc_id, title, plain_text_content, metadata, search_vector, vector_version)
    VALUES ('${NOTE}', ${q("Bob's; note")}, ${q(HARD_TEXT)}, '{"tags":["a;b","c''d"],"folderId":"${FOLDER}"}', journal_search_vector('Bob', 'café', '["x"]'), 2);
  INSERT INTO sync_records (local_id, entity_type, sync_status, remote_file_id, dirty_generation) VALUES
    ('${NOTE}', 'note', 'pending', 'file-1', 3), ('${FOLDER}', 'folder', 'synced', NULL, 0);
  INSERT INTO document_snapshots (doc_id, state_blob, state_vector, preview, word_count) VALUES ('${NOTE}', '\\xdeadbeef', '\\x00', ${q(HARD_TEXT)}, 7);
  INSERT INTO app_state (key, value) VALUES ('last-sync', '{"at": 1766470000000, "text": "a\\\\nb"}');
  INSERT INTO pending_image_uploads (id, note_doc_id, blob_data, content_type) VALUES (gen_random_uuid(), '${NOTE}', '\\x89504e47', 'image/png');
  INSERT INTO pending_image_deletions (note_doc_id, payload_key) VALUES ('${NOTE}', 'pay-1');
  INSERT INTO sync_errors (entity_id, entity_type, operation, error_message) VALUES ('${NOTE}', 'note', 'push', 'offline');
  INSERT INTO saved_searches (id, name, query, modified) VALUES (gen_random_uuid(), 'Mine', 'tag:x', 1);
  INSERT INTO job_queue (job_type, payload) VALUES ('noop', '{}');`;

/** Marks every change as sent. */
export const SYNCED_SQL = `
  UPDATE sync_records SET sync_status = 'synced';
  INSERT INTO sync_records (local_id, entity_type, sync_status) SELECT id, 'folder', 'synced' FROM folders ON CONFLICT DO NOTHING;
  UPDATE pending_image_uploads SET status = 'synced';
  UPDATE saved_searches SET pending = FALSE;`;

/** Writes to IndexedDB once, on `flush`: a write for each statement would take most of the tests' time. */
class SeedFs extends IdbFsV5 {
  async syncToFs() {}
  flush = () => super.syncToFs(false);
}

/** Opens the PostgreSQL 18 database with the 0.5 engine. `save` writes it to IndexedDB. */
export async function openPg18(key?: CryptoKey): Promise<{ pg: PGliteInterface; save(): Promise<void> }> {
  const plain = new SeedFs('journal-db-pg18');
  const fs = key ? new EncryptedFs({ backend: IndexedDbBackend.pair('journal-data'), key, mode: 'open-or-create' }) : plain;
  const pg = await PGliteV5.create({ fs: fs as never, extensions: { pg_trgm, unaccent, live } });
  return { pg: pg as unknown as PGliteInterface, save: key ? async () => {} : plain.flush };
}

/** Runs `sql` on the PostgreSQL 18 database, as a session of the 0.5 build. */
export async function editPg18(sql: string, key?: CryptoKey) {
  const { pg, save } = await openPg18(key);
  await pg.exec(sql);
  await save();
  await pg.close();
}

/** Leaves the PostgreSQL 18 database the 0.5 build had, plain, or encrypted with a key. */
export async function seedPg18(key?: CryptoKey, sql = SEED_SQL) {
  const { pg, save } = await openPg18(key);
  await initializeSchema(pg);
  await pg.exec(TRIGRAM_SEARCH_SQL);
  await pg.exec(sql);
  // A live query leaves its triggers in the database.
  await (pg as unknown as { live: { query(sql: string, params: unknown[], callback: () => void): Promise<unknown> } }).live.query('SELECT * FROM search_index', [], () => {});
  await save();
  await pg.close();
}

/** Every row of every table, as text. */
export async function allRows(pg: Pick<PGliteInterface, 'query'>): Promise<Record<string, string[]>> {
  const tables = await pg.query<{ name: string }>(`SELECT tablename AS name FROM pg_tables WHERE schemaname = 'public' ORDER BY 1`);
  const rows: Record<string, string[]> = {};
  for (const { name } of tables.rows) {
    const result = await pg.query<{ row: string }>(`SELECT t::text AS row FROM public."${name}" t ORDER BY 1`);
    rows[name] = result.rows.map(({ row }) => row);
  }
  return rows;
}

/**
 * Leaves the PostgreSQL 17 database of an older build, with its version stamp. PGlite 0.3 kept its
 * tables in `template1` and set no stamp.
 */
export async function seedPg17(version: '0.3' | '0.4') {
  const pg = version === '0.4' ? await PGliteV4.create('idb://journal-db') : await PGliteV3.create('idb://journal-db');
  await pg.exec(`CREATE TABLE search_index (doc_id uuid PRIMARY KEY, title text); INSERT INTO search_index VALUES ('${NOTE}', 'from 17')`);
  await pg.close();
  if (version === '0.4') localStorage.setItem('journal-pglite-version', '0.4');
}

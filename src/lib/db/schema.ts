/**
 * The app's database schema: the base tables (initializeSchema), the migration
 * chain (runMigrations) and the lazily enabled trigram search SQL.
 *
 * A separate module (not pglite.ts) so the test database builds the same schema
 * without pulling in the worker/boot code. Must not import ./pglite.
 */
import type { PGliteInterface } from '@electric-sql/pglite';
import { MAIN_FOLDER_ID } from '../homebase/config';
import { REQUEUE_THUMBNAIL_FAILURE_UPLOADS_SQL, SYNC_ERRORS_ACTIVE_INDEX_SQL } from './syncErrorsSchema';

// Bump whenever a new statement is added to runMigrations().
export const SCHEMA_VERSION = '14';

// pg_trgm and its GIN indexes. Run on demand by ensureTrigramSearch() in
// pglite.ts, not at boot (loading the extension costs ~1–2s). The title index is
// on the unaccented title, which the title substring and typo stages compare (#1229).
export const TRIGRAM_SEARCH_SQL = `
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE INDEX IF NOT EXISTS idx_search_title_unaccent_trgm ON search_index USING GIN(journal_unaccent(title) gin_trgm_ops);
  CREATE INDEX IF NOT EXISTS idx_search_content_trgm ON search_index USING GIN(plain_text_content gin_trgm_ops);
`;

export async function initializeSchema(database: PGliteInterface): Promise<void> {
  console.log('[DB Schema] Starting schema initialization...');

  // NOTE: pg_trgm is no longer enabled here — loading it costs ~1–2s and nothing
  // on the boot path uses trigram matching. It's enabled lazily on first search
  // via ensureTrigramSearch().

  // The applied schema revision lives INSIDE the database (not localStorage) so
  // it can never desync from the schema it guards: if the data dir is wiped or
  // evicted, this marker is gone too and full setup re-runs. Once a revision is
  // applied we skip BOTH the base-table DDL and the migration chain — they're
  // idempotent, but re-running them costs several hundred ms on every launch.
  // Bump SCHEMA_VERSION to force a re-run after a schema change.
  // The check is read-only: even `CREATE TABLE IF NOT EXISTS` is a write, and a
  // write on the idb:// VFS pays a full IndexedDB flush (~500ms) on every launch.
  // to_regclass (not catching 42P01) so a missing table can't abort a transaction.
  const start = performance.now();
  const meta = await database.query<{ present: boolean }>(
    `SELECT to_regclass('schema_meta') IS NOT NULL AS present`,
  );
  if (meta.rows[0]?.present) {
    const applied = await database.query<{ version: string }>(
      `SELECT version FROM schema_meta WHERE id = 1`,
    );
    if (applied.rows[0]?.version === SCHEMA_VERSION) {
      console.log(
        `[DB Schema] Schema up to date, skipping schema setup in ${Math.round(performance.now() - start)}ms`,
      );
      return;
    }
  }

  await database.exec(
    `CREATE TABLE IF NOT EXISTS schema_meta (id INTEGER PRIMARY KEY, version TEXT NOT NULL);`,
  );

  await database.exec(`
    -- Create document_updates table (Yjs source of truth)
    CREATE TABLE IF NOT EXISTS document_updates (
      id SERIAL PRIMARY KEY,
      doc_id UUID NOT NULL,
      update_blob BYTEA NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );
    
    CREATE INDEX IF NOT EXISTS idx_document_updates_doc_id 
    ON document_updates(doc_id);

    -- Create search_index table (derived state for FTS)
    CREATE TABLE IF NOT EXISTS search_index (
      doc_id UUID PRIMARY KEY,
      title TEXT NOT NULL DEFAULT 'Untitled',
      plain_text_content TEXT DEFAULT '',
      metadata JSONB NOT NULL DEFAULT '{}',
      search_vector tsvector,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_search_index_title 
    ON search_index(title);

    -- Create folders table
    CREATE TABLE IF NOT EXISTS folders (
      id UUID PRIMARY KEY,
      name TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );

    -- Create job_queue table for background tasks
    CREATE TABLE IF NOT EXISTS job_queue (
      id SERIAL PRIMARY KEY,
      job_type TEXT NOT NULL,
      payload JSONB NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      error_message TEXT,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      processed_at TIMESTAMP WITH TIME ZONE
    );

    CREATE INDEX IF NOT EXISTS idx_job_queue_status 
    ON job_queue(status);

    -- Create app_state table for session persistence
    CREATE TABLE IF NOT EXISTS app_state (
      key TEXT PRIMARY KEY,
      value JSONB NOT NULL,
      updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );

    -- Create sync_records table for local ↔ remote mapping
    CREATE TABLE IF NOT EXISTS sync_records (
      local_id UUID PRIMARY KEY,
      entity_type TEXT NOT NULL,
      remote_file_id TEXT,
      version_tag TEXT,
      last_synced_at TIMESTAMP WITH TIME ZONE,
      sync_status TEXT NOT NULL DEFAULT 'pending',
      content_hash TEXT,
      encrypted_key_header TEXT,
      author_odin_id TEXT,
      global_transit_id TEXT,
      dirty_generation INTEGER NOT NULL DEFAULT 0,
      zk_drive BOOLEAN NOT NULL DEFAULT FALSE
    );

    CREATE INDEX IF NOT EXISTS idx_sync_records_status ON sync_records(sync_status);
    CREATE INDEX IF NOT EXISTS idx_sync_records_type ON sync_records(entity_type);

    -- Create pending_image_uploads table for retry queue
    CREATE TABLE IF NOT EXISTS pending_image_uploads (
      id UUID PRIMARY KEY,
      note_doc_id UUID NOT NULL,
      blob_data BYTEA NOT NULL,
      content_type TEXT NOT NULL,
      status TEXT NOT NULL DEFAULT 'pending',
      retry_count INTEGER DEFAULT 0,
      payload_key TEXT,
      next_retry_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
    );

    CREATE INDEX IF NOT EXISTS idx_pending_uploads_status ON pending_image_uploads(status);
    CREATE INDEX IF NOT EXISTS idx_pending_uploads_note ON pending_image_uploads(note_doc_id);

    -- Create sync_errors table for tracking sync failures
    CREATE TABLE IF NOT EXISTS sync_errors (
      id SERIAL PRIMARY KEY,
      entity_id UUID NOT NULL,
      entity_type TEXT NOT NULL,
      operation TEXT NOT NULL,
      error_message TEXT NOT NULL,
      error_code TEXT,
      retry_count INTEGER DEFAULT 0,
      next_retry_at TIMESTAMP WITH TIME ZONE,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      resolved_at TIMESTAMP WITH TIME ZONE,
      permanent BOOLEAN NOT NULL DEFAULT FALSE
    );

    CREATE INDEX IF NOT EXISTS idx_sync_errors_entity ON sync_errors(entity_id);
    CREATE INDEX IF NOT EXISTS idx_sync_errors_unresolved ON sync_errors(resolved_at) WHERE resolved_at IS NULL;

    -- Insert Main folder if not exists
    INSERT INTO folders (id, name)
    VALUES ('${MAIN_FOLDER_ID}', 'Main')
    ON CONFLICT (id) DO NOTHING;

    -- Create pending_image_deletions table for tracking image payloads to delete
    CREATE TABLE IF NOT EXISTS pending_image_deletions (
      id SERIAL PRIMARY KEY,
      note_doc_id UUID NOT NULL,
      payload_key TEXT NOT NULL,
      created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
      UNIQUE(note_doc_id, payload_key)
    );
    CREATE INDEX IF NOT EXISTS idx_pending_deletions_note ON pending_image_deletions(note_doc_id);
  `);

  console.log('[DB Schema] Base tables created');

  await runMigrations(database);
  await database.query(
    `INSERT INTO schema_meta (id, version) VALUES (1, $1)
     ON CONFLICT (id) DO UPDATE SET version = $1`,
    [SCHEMA_VERSION],
  );
}

async function runMigrations(database: PGliteInterface): Promise<void> {
  console.log('[DB Migration] Starting migrations...');

  // pg_trgm and its trigram indexes are enabled lazily on first search via
  // ensureTrigramSearch() — intentionally not created here.

  // Drop the unused vector_embedding column (nothing reads or writes it)
  try {
    await database.exec(`
      ALTER TABLE search_index DROP COLUMN IF EXISTS vector_embedding;
    `);
    console.log('[DB Migration] vector_embedding column dropped');
  } catch (error) {
    console.warn('[DB Migration] Could not drop vector_embedding column:', error);
  }

  // Add search_vector column for FTS if it doesn't exist
  try {
    await database.exec(`
      ALTER TABLE search_index ADD COLUMN IF NOT EXISTS search_vector tsvector;
    `);
    console.log('[DB Migration] search_vector column ensured');
  } catch (error) {
    console.warn('[DB Migration] Could not add search_vector column:', error);
  }

  // Create GIN index for full-text search
  try {
    await database.exec(`
      CREATE INDEX IF NOT EXISTS idx_search_fts 
      ON search_index USING GIN(search_vector);
    `);
    console.log('[DB Migration] FTS GIN index ensured');
  } catch (error) {
    console.warn('[DB Migration] Could not create FTS index:', error);
  }

  // Create BTREE expression index on metadata folderId for folder filtering
  try {
    await database.exec(`
        CREATE INDEX IF NOT EXISTS idx_search_metadata_folderid
        ON search_index ((metadata->>'folderId'));
    `);
    console.log('[DB Migration] Metadata folderId index ensured');
  } catch (error) {
    console.warn('[DB Migration] Could not create metadata folderId index:', error);
  }

  // BTREE expression index on the modified timestamp so MODIFIED_DESC note
  // lists and the `[[` picker read in index order instead of seq-scan + sort.
  // Indexes the raw ISO-8601 text; must match MODIFIED_DESC in queries.ts.
  try {
    await database.exec(`
        CREATE INDEX IF NOT EXISTS idx_search_metadata_modified
        ON search_index ((metadata->'timestamps'->>'modified') DESC NULLS LAST);
    `);
    console.log('[DB Migration] Metadata modified index ensured');
  } catch (error) {
    console.warn('[DB Migration] Could not create metadata modified index:', error);
  }

  // Accent-insensitive full text over title, tags and body (#1229). The `journal`
  // config is `english` with unaccent before the stemmer, so `cafe` finds "café".
  // journal_search_vector is the only place the vector expression lives; rows
  // written before it have vector_version 1 and are rebuilt in the background
  // (searchReindex.ts), never here: rewriting every vector takes seconds.
  // CREATE TEXT SEARCH CONFIGURATION has no IF NOT EXISTS. Not caught: every
  // search_index write calls journal_search_vector, so a schema without it must
  // fail the boot rather than be stamped as applied.
  await database.exec(`
    CREATE EXTENSION IF NOT EXISTS unaccent;
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_ts_config WHERE cfgname = 'journal') THEN
        CREATE TEXT SEARCH CONFIGURATION journal (COPY = english);
        ALTER TEXT SEARCH CONFIGURATION journal
          ALTER MAPPING FOR hword, hword_part, word WITH unaccent, english_stem;
      END IF;
    END $$;
    CREATE OR REPLACE FUNCTION journal_search_vector(title text, body text, tags jsonb) RETURNS tsvector
    LANGUAGE sql IMMUTABLE AS $$
      SELECT setweight(to_tsvector('journal', COALESCE(title, '')), 'A') ||
             setweight(to_tsvector('journal', COALESCE(
               (SELECT string_agg(tag, ' ') FROM jsonb_array_elements_text(
                  CASE WHEN jsonb_typeof(tags) = 'array' THEN tags ELSE '[]'::jsonb END) AS tag), '')), 'B') ||
             setweight(to_tsvector('journal', COALESCE(body, '')), 'C')
    $$;
    -- unaccent(text) is only STABLE, so an index needs this IMMUTABLE wrapper.
    CREATE OR REPLACE FUNCTION journal_unaccent(text) RETURNS text
    LANGUAGE sql IMMUTABLE STRICT PARALLEL SAFE AS $$
      SELECT public.unaccent('public.unaccent'::regdictionary, $1)
    $$;
    ALTER TABLE search_index ADD COLUMN IF NOT EXISTS vector_version SMALLINT NOT NULL DEFAULT 1;
    CREATE INDEX IF NOT EXISTS idx_search_vector_old ON search_index (doc_id) WHERE vector_version < 2;
    DROP INDEX IF EXISTS idx_search_title_trgm;
  `);

  // Populate search_vector for existing documents that don't have it
  try {
    await database.exec(`
      UPDATE search_index
      SET search_vector = journal_search_vector(title, plain_text_content, metadata->'tags'), vector_version = 2
      WHERE search_vector IS NULL;
    `);
    console.log('[DB Migration] Populated search_vector for existing documents');
  } catch (error) {
    console.warn('[DB Migration] Could not populate search_vector:', error);
  }

  console.log('[DB Migration] Migrations complete');

  // Create job_queue if not exists (for existing dbs)
  try {
    await database.exec(`
      CREATE TABLE IF NOT EXISTS job_queue (
        id SERIAL PRIMARY KEY,
        job_type TEXT NOT NULL,
        payload JSONB NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        error_message TEXT,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        processed_at TIMESTAMP WITH TIME ZONE
      );
      CREATE INDEX IF NOT EXISTS idx_job_queue_status ON job_queue(status);
    `);
  } catch {
    // Table might already exist
  }

  // Create app_state if not exists (for existing dbs)
  try {
    await database.exec(`
      CREATE TABLE IF NOT EXISTS app_state (
        key TEXT PRIMARY KEY,
        value JSONB NOT NULL,
        updated_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
    `);
  } catch {
    // Table might already exist
  }

  // Create sync_records if not exists (for existing dbs)
  try {
    await database.exec(`
      CREATE TABLE IF NOT EXISTS sync_records (
        local_id UUID PRIMARY KEY,
        entity_type TEXT NOT NULL,
        remote_file_id TEXT,
        version_tag TEXT,
        last_synced_at TIMESTAMP WITH TIME ZONE,
        sync_status TEXT NOT NULL DEFAULT 'pending',
        content_hash TEXT,
        encrypted_key_header TEXT,
        author_odin_id TEXT,
        global_transit_id TEXT
      );
      CREATE INDEX IF NOT EXISTS idx_sync_records_status ON sync_records(sync_status);
      CREATE INDEX IF NOT EXISTS idx_sync_records_type ON sync_records(entity_type);
    `);
  } catch {
    // Table might already exist
  }

  // Add content_hash column if it doesn't exist
  try {
    await database.exec(`
      ALTER TABLE sync_records ADD COLUMN IF NOT EXISTS content_hash TEXT;
    `);
    console.log('[DB Migration] content_hash column ensured');
  } catch (error) {
    console.warn('[DB Migration] Could not add content_hash column:', error);
  }

  // Add encrypted_key_header column if it doesn't exist (for version conflict optimization)
  try {
    await database.exec(`
      ALTER TABLE sync_records ADD COLUMN IF NOT EXISTS encrypted_key_header TEXT;
    `);
    console.log('[DB Migration] encrypted_key_header column ensured');
  } catch (error) {
    console.warn('[DB Migration] Could not add encrypted_key_header column:', error);
  }

  // Add collaboration peer tracking columns for sync_records
  try {
    await database.exec(`
      ALTER TABLE sync_records ADD COLUMN IF NOT EXISTS author_odin_id TEXT;
      ALTER TABLE sync_records ADD COLUMN IF NOT EXISTS global_transit_id TEXT;
    `);
    console.log('[DB Migration] collaboration peer columns ensured');
  } catch (error) {
    console.warn('[DB Migration] Could not add collaboration peer columns:', error);
  }

  // Add dirty_generation column — autosave generation guard so a slow push cannot
  // clobber a 'pending' status set by an edit made during the push (plan 004).
  try {
    await database.exec(`
      ALTER TABLE sync_records ADD COLUMN IF NOT EXISTS dirty_generation INTEGER NOT NULL DEFAULT 0;
    `);
    console.log('[DB Migration] dirty_generation column ensured');
  } catch (error) {
    console.warn('[DB Migration] Could not add dirty_generation column:', error);
  }

  // Private notes (#1540): the note's file is on the zero-knowledge drive, not the journal drive.
  try {
    await database.exec(`
      ALTER TABLE sync_records ADD COLUMN IF NOT EXISTS zk_drive BOOLEAN NOT NULL DEFAULT FALSE;
    `);
  } catch (error) {
    console.warn('[DB Migration] Could not add sync_records.zk_drive column:', error);
  }

  // Create pending_image_uploads if not exists (for existing dbs)
  try {
    await database.exec(`
      CREATE TABLE IF NOT EXISTS pending_image_uploads (
        id UUID PRIMARY KEY,
        note_doc_id UUID NOT NULL,
        blob_data BYTEA NOT NULL,
        content_type TEXT NOT NULL,
        status TEXT NOT NULL DEFAULT 'pending',
        retry_count INTEGER DEFAULT 0,
        payload_key TEXT,
        next_retry_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_pending_uploads_status ON pending_image_uploads(status);
      CREATE INDEX IF NOT EXISTS idx_pending_uploads_note ON pending_image_uploads(note_doc_id);
    `);
  } catch {
    // Table might already exist
  }

  // Add next_retry_at column if it doesn't exist
  try {
    await database.exec(`
      ALTER TABLE pending_image_uploads ADD COLUMN IF NOT EXISTS next_retry_at TIMESTAMP WITH TIME ZONE;
    `);
  } catch {
    // Column might already exist
  }

  // Create sync_errors table if not exists (for existing dbs)
  try {
    await database.exec(`
      CREATE TABLE IF NOT EXISTS sync_errors (
        id SERIAL PRIMARY KEY,
        entity_id UUID NOT NULL,
        entity_type TEXT NOT NULL,
        operation TEXT NOT NULL,
        error_message TEXT NOT NULL,
        error_code TEXT,
        retry_count INTEGER DEFAULT 0,
        next_retry_at TIMESTAMP WITH TIME ZONE,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        resolved_at TIMESTAMP WITH TIME ZONE
      );
      CREATE INDEX IF NOT EXISTS idx_sync_errors_entity ON sync_errors(entity_id);
      CREATE INDEX IF NOT EXISTS idx_sync_errors_unresolved ON sync_errors(resolved_at) WHERE resolved_at IS NULL;
    `);
  } catch {
    // Table might already exist
  }

  // Dedupe existing unresolved sync_errors rows and enforce one active row per
  // (entity_id, operation) going forward, so recordSyncError can upsert with backoff (#146).
  try {
    await database.exec(SYNC_ERRORS_ACTIVE_INDEX_SQL);
    console.log('[DB Migration] sync_errors active index ensured');
  } catch (error) {
    console.warn('[DB Migration] Could not create sync_errors active index:', error);
  }

  // A 4xx the server will keep refusing: no automatic retry until the user asks (#874)
  try {
    await database.exec(`
      ALTER TABLE sync_errors ADD COLUMN IF NOT EXISTS permanent BOOLEAN NOT NULL DEFAULT FALSE;
    `);
  } catch (error) {
    console.warn('[DB Migration] Could not add sync_errors.permanent column:', error);
  }

  try {
    await database.exec(REQUEUE_THUMBNAIL_FAILURE_UPLOADS_SQL);
  } catch (error) {
    console.warn('[DB Migration] Could not requeue images that failed on their thumbnails:', error);
  }

  // Create pending_image_deletions if not exists (for existing dbs)
  try {
    await database.exec(`
      CREATE TABLE IF NOT EXISTS pending_image_deletions (
        id SERIAL PRIMARY KEY,
        note_doc_id UUID NOT NULL,
        payload_key TEXT NOT NULL,
        created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP,
        UNIQUE(note_doc_id, payload_key)
      );
      CREATE INDEX IF NOT EXISTS idx_pending_deletions_note ON pending_image_deletions(note_doc_id);
    `);
  } catch {
    // Table might already exist
  }

  // Shared folders (#618): every note in a public folder is public.
  try {
    await database.exec(`
      ALTER TABLE folders ADD COLUMN IF NOT EXISTS is_public BOOLEAN NOT NULL DEFAULT FALSE;
    `);
  } catch (error) {
    console.warn('[DB Migration] Could not add folders.is_public column:', error);
  }

  // Locked folders (#1427): every note in a locked folder is locked.
  try {
    await database.exec(`
      ALTER TABLE folders ADD COLUMN IF NOT EXISTS locked BOOLEAN NOT NULL DEFAULT FALSE;
    `);
  } catch (error) {
    console.warn('[DB Migration] Could not add folders.locked column:', error);
  }

  // Version history: full-state snapshots taken before compaction (#158). Local only.
  try {
    await database.exec(`
      CREATE TABLE IF NOT EXISTS document_snapshots (
        id SERIAL PRIMARY KEY,
        doc_id UUID NOT NULL,
        state_blob BYTEA NOT NULL,
        state_vector BYTEA NOT NULL,
        preview TEXT NOT NULL DEFAULT '',
        word_count INT NOT NULL DEFAULT 0,
        created_at TIMESTAMPTZ NOT NULL DEFAULT CURRENT_TIMESTAMP
      );
      CREATE INDEX IF NOT EXISTS idx_snapshots_doc_created ON document_snapshots (doc_id, created_at DESC);
    `);
  } catch (error) {
    console.warn('[DB Migration] Could not create document_snapshots table:', error);
  }

  // Saved searches (#1645). `modified` is ms since epoch; a deleted row waits for its remote delete.
  await database.exec(`
    CREATE TABLE IF NOT EXISTS saved_searches (
      id UUID PRIMARY KEY,
      name TEXT NOT NULL,
      query TEXT NOT NULL,
      modified BIGINT NOT NULL,
      deleted BOOLEAN NOT NULL DEFAULT FALSE,
      pending BOOLEAN NOT NULL DEFAULT TRUE,
      file_id TEXT,
      version_tag TEXT
    );
  `);
}

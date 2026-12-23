/**
 * Real-engine round trips for the move of a PostgreSQL 17 database (PGlite 0.3 and 0.4) to the live
 * engine: the dump as the old worker makes it (oldEngines.ts), restored as the live one does
 * (restoreDump.ts). Guards future bumps of pglite / pglite-tools / the retired engines against silently
 * breaking the upgrade path. pgliteMove.test.ts has the PostgreSQL 18 databases, and the launches around it.
 */
import 'fake-indexeddb/auto';
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { PGlite as PGliteV3 } from 'pglite-v3';
import { PGlite as PGliteV4 } from 'pglite-v4';
import { pg_trgm as pg_trgm_v4 } from 'pglite-v4/contrib/pg_trgm';
import { PGlite as PGliteV5 } from 'pglite-v5';
import { pg_trgm as pg_trgm_v5 } from 'pglite-v5/contrib/pg_trgm';
import { DATA_DIRS } from '../lib/db/localDatabases';
import { dumpOldDatabase } from '../lib/db/oldEngines';
import { readRestored, restoreDump, splitDump } from '../lib/db/restoreDump';
import { initializeSchema } from '../lib/db/schema';
import { resetDevice } from './databaseTabs';

const DOC_ID = '00000000-0000-0000-0000-000000000001';

const LEGACY_SEED = `
  CREATE TABLE schema_meta (id INTEGER PRIMARY KEY, version TEXT NOT NULL);
  INSERT INTO schema_meta VALUES (1, '3');
  CREATE TABLE document_updates (id SERIAL PRIMARY KEY, doc_id UUID NOT NULL, update_blob BYTEA NOT NULL);
  CREATE TABLE search_index (
    doc_id UUID PRIMARY KEY, title TEXT NOT NULL, metadata JSONB NOT NULL DEFAULT '{}',
    vector_embedding REAL[], search_vector tsvector
  );
  CREATE TABLE folders (id UUID PRIMARY KEY, name TEXT NOT NULL);
  CREATE EXTENSION IF NOT EXISTS pg_trgm;
  CREATE INDEX idx_search_title_trgm ON search_index USING GIN(title gin_trgm_ops);
  INSERT INTO folders VALUES ('00000000-0000-0000-0000-0000000000f1', 'Legacy folder');
  INSERT INTO document_updates (doc_id, update_blob) VALUES ('${DOC_ID}', '\\xdeadbeef00'), ('${DOC_ID}', '\\x01');
  INSERT INTO search_index VALUES (
    '${DOC_ID}', 'héllo ''quoted'' 🎉', '{"folderId":"f1","tags":["a"]}', '{1.5,2.25}',
    to_tsvector('english', 'hello world')
  );
`;

/**
 * What the shipped 0.4 build left in `postgres`: initializeSchema's tables, with
 * no notes in them. schema_meta carries a row, as it always does in the field.
 */
const EMPTY_SCHEMA = `
  CREATE TABLE schema_meta (id INTEGER PRIMARY KEY, version TEXT NOT NULL);
  INSERT INTO schema_meta VALUES (1, '3');
  CREATE TABLE document_updates (id SERIAL PRIMARY KEY, doc_id UUID NOT NULL, update_blob BYTEA NOT NULL);
  CREATE TABLE search_index (doc_id UUID PRIMARY KEY, title TEXT NOT NULL DEFAULT 'Untitled');
  CREATE TABLE folders (id UUID PRIMARY KEY, name TEXT NOT NULL);
`;

beforeEach(resetDevice);

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Leaves a database of the 0.4 build, in `postgres` or in PGlite 0.3's `template1`. */
async function seedV4(sql: string, database?: string) {
  const legacy = await PGliteV4.create(DATA_DIRS.pg17, { database, extensions: { pg_trgm: pg_trgm_v4 } });
  await legacy.exec(sql);
  await legacy.close();
}

const dump = (storedVersion: string | null = '0.4') => dumpOldDatabase({ dataDir: DATA_DIRS.pg17, storedVersion });

async function restore(target: PGlite, { sql, ...origin }: Awaited<ReturnType<typeof dump>>) {
  await restoreDump(target, sql!, origin);
  // The app restores in an engine of its own: pg_dump empties the search_path for the session.
  await target.exec('RESET search_path;');
}

async function newTarget(): Promise<PGlite> {
  // The app's worker engine: pg_trgm and unaccent loaded, neither created yet.
  return PGlite.create({ extensions: { pg_trgm, unaccent } });
}

async function expectLegacyData(db: PGlite) {
  // Unqualified names: proves RESET search_path undid pg_dump's session-wide ''.
  const docs = await db.query<{ doc_id: string; hex: string }>(
    `SELECT doc_id, encode(update_blob, 'hex') AS hex FROM document_updates ORDER BY id`,
  );
  expect(docs.rows.map((r) => r.hex)).toEqual(['deadbeef00', '01']);

  const search = await db.query<{
    title: string;
    metadata: { folderId: string; tags: string[] };
    vector_embedding: number[];
    search_vector: string;
  }>(`SELECT title, metadata, vector_embedding, search_vector FROM search_index`);
  expect(search.rows).toEqual([
    {
      title: "héllo 'quoted' 🎉",
      metadata: { folderId: 'f1', tags: ['a'] },
      vector_embedding: [1.5, 2.25],
      search_vector: "'hello':1 'world':2",
    },
  ]);

  // The trigram index (and so the pg_trgm extension) came across and works.
  const trgm = await db.query(`SELECT title FROM search_index WHERE title % 'héllo quoted'`);
  expect(trgm.rows).toHaveLength(1);
  const idx = await db.query(`SELECT 1 FROM pg_indexes WHERE indexname = 'idx_search_title_trgm'`);
  expect(idx.rows).toHaveLength(1);

  // SERIAL sequence position survived: a new row doesn't collide with legacy ids.
  const inserted = await db.query<{ id: number }>(
    `INSERT INTO document_updates (doc_id, update_blob) VALUES ('${DOC_ID}', '\\x02') RETURNING id`,
  );
  expect(inserted.rows[0].id).toBeGreaterThan(2);

  const meta = await db.query<{ version: string }>(`SELECT version FROM schema_meta`);
  expect(meta.rows).toEqual([{ version: '3' }]);
}

describe('a PostgreSQL 17 database, dumped and restored into the live engine', () => {
  it('round-trips a v0.4 database', async () => {
    await seedV4(LEGACY_SEED);
    const target = await newTarget();
    await restore(target, await dump());
    await expectLegacyData(target);
    await target.close();
  }, 60_000);

  it('restores into an empty database only, and otherwise changes nothing', async () => {
    await seedV4(LEGACY_SEED);
    const target = await newTarget();
    await target.exec(`CREATE TABLE folders (id UUID PRIMARY KEY, name TEXT NOT NULL); INSERT INTO folders VALUES (gen_random_uuid(), 'Main')`);

    await expect(restore(target, await dump())).rejects.toThrow('already exists');

    const tables = await target.query(`SELECT tablename FROM pg_tables WHERE schemaname = 'public'`);
    expect(tables.rows).toEqual([{ tablename: 'folders' }]);
    expect((await target.query('SELECT name FROM public.folders')).rows).toEqual([{ name: 'Main' }]);
    await target.close();
  }, 60_000);

  it('never restores twice, and tells which state of the old database it has', async () => {
    await seedV4(LEGACY_SEED);
    const target = await newTarget();
    expect(await readRestored(target)).toEqual({ complete: false, origin: null });
    const dumped = await dump();
    await restore(target, dumped);
    // Leaves a row of its own behind (the sequence check), so a second restore
    // would be visible as data loss.
    await expectLegacyData(target);

    await expect(restore(target, dumped)).rejects.toThrow('already exists');
    const rows = await target.query<{ c: number }>(`SELECT count(*)::int AS c FROM document_updates`);
    expect(rows.rows[0].c).toBe(3);
    expect(await readRestored(target)).toEqual({ complete: true, origin: { fingerprint: dumped.fingerprint, unsynced: [] } });
    await target.close();
  }, 60_000);

  it('drops vector_embedding when initializeSchema runs after the restore, rows intact', async () => {
    await seedV4(LEGACY_SEED);
    const target = await newTarget();
    await restore(target, await dump());
    await initializeSchema(target);

    const cols = await target.query(
      `SELECT 1 FROM information_schema.columns WHERE table_name = 'search_index' AND column_name = 'vector_embedding'`,
    );
    expect(cols.rows).toHaveLength(0);
    const rows = await target.query<{ title: string; sv: string }>(
      `SELECT title, search_vector::text AS sv FROM search_index`,
    );
    expect(rows.rows).toEqual([{ title: "héllo 'quoted' 🎉", sv: "'hello':1 'world':2" }]);
    await target.close();
  }, 60_000);

  it('builds accent-insensitive search vectors on the restored rows after initializeSchema (#1229)', async () => {
    await seedV4(LEGACY_SEED);
    const target = await newTarget();
    await restore(target, await dump());
    await initializeSchema(target);
    await target.exec(
      `UPDATE search_index SET search_vector = journal_search_vector(title, NULL, metadata->'tags'), vector_version = 2`,
    );

    const hits = await target.query(
      `SELECT 1 FROM search_index WHERE search_vector @@ to_tsquery('journal', 'hello')`,
    );
    expect(hits.rows).toHaveLength(1);
    await target.close();
  }, 60_000);

  it('recovers a 0.4 dir whose schema is in postgres but whose data is in template1', async () => {
    // The exact field state of the cohort this exists for: the shipped physical
    // 0.3→0.4 migration never moved v0.3 data out of template1, and the 0.4
    // build then created its empty schema in `postgres`. Gating the dump on
    // "postgres has no tables" would find 4 tables here and migrate nothing.
    await seedV4(EMPTY_SCHEMA);
    await seedV4(LEGACY_SEED, 'template1');

    const dumped = await dump();
    expect(dumped.leftBehind).toBe(false);
    const target = await newTarget();
    await restore(target, dumped);
    await expectLegacyData(target);
    await target.close();
  }, 60_000);

  it('dumps postgres, not template1, when both have notes, and says that tables stay behind', async () => {
    await seedV4(LEGACY_SEED);
    await seedV4(`CREATE TABLE folders (id UUID PRIMARY KEY, name TEXT NOT NULL)`, 'template1');

    const dumped = await dump();
    expect(dumped.leftBehind).toBe(true);
    const target = await newTarget();
    await restore(target, dumped);
    await expectLegacyData(target);
    await target.close();
  }, 60_000);

  it('falls back to the 0.5 engine for a PostgreSQL 18 dir stamped 0.4', async () => {
    // Fresh installs made while PGlite 0.5 ran against the legacy dir left a
    // Postgres 18 data dir there. The v0.4 engine refuses it for real here.
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    const pg18 = await PGliteV5.create(DATA_DIRS.pg17, { extensions: { pg_trgm: pg_trgm_v5 } });
    await pg18.exec(LEGACY_SEED);
    await pg18.close();

    const target = await newTarget();
    await restore(target, await dump());
    await expectLegacyData(target);
    await target.close();
  }, 60_000);

  it('opens a v0.3 data dir with the v0.4 engine, without the v0.3 engine', async () => {
    // Both are Postgres 17 — which is why the v0.3 engine no longer ships. It survives as a
    // devDependency only to build this fixture. v0.3 kept user tables in
    // template1, so an unstamped dir has to be opened on that database.
    const v3 = await PGliteV3.create(DATA_DIRS.pg17);
    await v3.exec(`CREATE TABLE folders (id UUID PRIMARY KEY, name TEXT NOT NULL);
      INSERT INTO folders VALUES ('00000000-0000-0000-0000-0000000000f1', 'From v0.3');`);
    await v3.close();

    const target = await newTarget();
    await restore(target, await dump(null));
    const folders = await target.query<{ name: string }>(`SELECT name FROM folders`);
    expect(folders.rows).toEqual([{ name: 'From v0.3' }]);
    await target.close();
  }, 60_000);
});

describe('splitDump', () => {
  /** Splits after every statement. */
  const split = (sql: string) => [...splitDump(new TextEncoder().encode(sql), 1)].map(({ statements }) => statements.trim()).filter(Boolean);

  it('ends a statement at its own semicolon only', () => {
    const statements = [
      `INSERT INTO a VALUES ('it''s; "a" $$ -- b', 'c\\');`,
      `CREATE TABLE "odd;'name" (b text);`,
      `CREATE FUNCTION f() RETURNS text AS $_$ SELECT ';' || $$;$$; $_$ LANGUAGE sql;`,
      `-- a comment; isn't one\nSELECT 1;`,
    ];
    expect(split(statements.join('\n'))).toEqual(statements);
  });

  it("leaves out psql's lines, but not a note's line that looks like one", () => {
    expect(split(`\\restrict key\nSELECT 1;\nINSERT INTO a VALUES ('\n\\restrict me');\n\\unrestrict key\n`)).toEqual([
      'SELECT 1;',
      `INSERT INTO a VALUES ('\n\\restrict me');`,
    ]);
  });

  it('gives whole statements of about the batch size, and how far they reach', () => {
    const sql = new TextEncoder().encode(`SELECT 'é1';`.repeat(100));
    const batches = [...splitDump(sql, 100)];
    expect(batches.map(({ statements }) => statements).join('')).toBe(new TextDecoder().decode(sql));
    expect(batches.every(({ statements }) => statements.endsWith(';'))).toBe(true);
    expect(batches).toHaveLength(13);
    expect(batches.at(-1)!.end).toBe(sql.length);
  });
});

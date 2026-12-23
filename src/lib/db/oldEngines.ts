/**
 * Reads the databases of retired engines, in pglite-old-worker.ts: PGlite 0.5 (PostgreSQL 18) and
 * 0.3 and 0.4 (both 17, which the 0.4 engine opens). Each engine is imported only when it is used.
 */
import type { IdbFs, PGlite } from '@electric-sql/pglite';
import type { DatabaseSource, OpenedDatabase } from './databaseWorker';
import { databaseFingerprint, DATA_DIRS, PG18_ENCRYPTED_STORE } from './localDatabases';
import { countUnsyncedChanges, listUnsyncedChanges } from './queries/unsyncedChanges';
import type { DumpOrigin } from './restoreDump';
import { initializeSchema } from './schema';
import { createDetachedFs, type WorkerFs } from './workerFs';

export interface OldDatabase extends DatabaseSource {
  /** The version stamp a PostgreSQL 17 database was found with: null means PGlite 0.3 wrote it. */
  storedVersion?: string | null;
}

/** Makes the filesystem for an engine, from that engine's own IdbFs. */
type MakeFs = (EngineIdbFs: typeof IdbFs) => Promise<WorkerFs>;

// What PGlite throws when Postgres refuses a data dir, e.g. one written by a different major version.
const INIT_FAILED_MESSAGE = 'PGlite failed to initialize properly';

// The engines' classes are distinct TypeScript types with the same API, hence the casts.
async function openPg18(makeFs: MakeFs, database?: string): Promise<OpenedDatabase> {
  const { PGlite: PGliteV5, IdbFs: IdbFsV5 } = await import('pglite-v5');
  const { pg_trgm } = await import('pglite-v5/contrib/pg_trgm');
  const { unaccent } = await import('pglite-v5/contrib/unaccent');
  const { live } = await import('pglite-v5/live');
  const { fs, flush } = await makeFs(IdbFsV5 as unknown as typeof IdbFs);
  const options = {
    fs,
    database,
    relaxedDurability: true,
    startParams: [...PGliteV5.defaultStartParams, '-c', 'wal_recycle=off'],
    extensions: { pg_trgm, unaccent, live },
  };
  return { pg: (await PGliteV5.create(options as never)) as unknown as PGlite, flush };
}

/**
 * Opens a PostgreSQL 17 data dir with the 0.4 engine, falling back to the 0.5 engine when the dir
 * turns out to be PostgreSQL 18 (fresh installs made while PGlite 0.5 ran against the old dir).
 */
async function openWithLegacyEngines(makeFs: MakeFs, database?: string): Promise<OpenedDatabase> {
  const { PGlite: PGliteV4, IdbFs: IdbFsV4 } = await import('pglite-v4');
  const { pg_trgm } = await import('pglite-v4/contrib/pg_trgm');
  const { unaccent } = await import('pglite-v4/contrib/unaccent');
  const { live } = await import('pglite-v4/live');
  const { fs, flush } = await makeFs(IdbFsV4 as unknown as typeof IdbFs);
  const options = { fs, database, relaxedDurability: true, extensions: { pg_trgm, unaccent, live } };
  try {
    return { pg: (await PGliteV4.create(options as never)) as unknown as PGlite, flush };
  } catch (err) {
    if (!(err instanceof Error && err.message === INIT_FAILED_MESSAGE)) throw err;
    console.warn('[DB] The 0.4 engine refused the old database; retrying with the 0.5 engine');
    return openPg18(makeFs, database);
  }
}

/** Opens an old database with its engine, on the filesystem `makeFs` gives. */
export function openOldDatabase(old: OldDatabase, makeFs: MakeFs, database?: string): Promise<OpenedDatabase> {
  if (old.dataDir !== DATA_DIRS.pg17) return openPg18(makeFs, database);
  // PGlite 0.3 kept user tables in `template1` rather than `postgres`, the later default.
  return openWithLegacyEngines(makeFs, database ?? (old.storedVersion === null ? 'template1' : undefined));
}

const fingerprintOf = ({ dataDir, key }: OldDatabase) =>
  databaseFingerprint({ engine: dataDir === DATA_DIRS.pg17 ? 'pg17' : 'pg18', encrypted: key !== undefined });

const READ_ATTEMPTS = 3;

/**
 * Runs `read` on an old database loaded into memory; nothing done to that copy reaches the stored
 * one. A tab on an old build can write while the files are loaded, which would mix two states of
 * the database, so its fingerprint must be the same before and after.
 */
async function readOldDatabase<T>(old: OldDatabase, read: (pg: PGlite) => Promise<T>, database?: string): Promise<T & { fingerprint: string }> {
  const source = { ...old, encryptedStore: PG18_ENCRYPTED_STORE };
  for (let attempt = 1; ; attempt++) {
    const fingerprint = await fingerprintOf(old);
    const opened = await openOldDatabase(old, (EngineIdbFs) => createDetachedFs(source, 'open', EngineIdbFs), database).catch((err: Error) => err);
    const unchanged = fingerprint === (await fingerprintOf(old));
    if (opened instanceof Error) {
      if (unchanged) throw opened;
    } else {
      try {
        if (unchanged) return { ...(await read(opened.pg)), fingerprint };
      } finally {
        await opened.pg.close();
      }
    }
    if (attempt === READ_ATTEMPTS) throw new Error('Another tab kept changing the old database while it was read');
  }
}

const tableCount = async (pg: PGlite) =>
  (await pg.query<{ count: number }>(`SELECT count(*)::int AS count FROM pg_tables WHERE schemaname = 'public'`)).rows[0].count;

/**
 * Whether a database has notes: rows in the app's data tables or, in PGlite 0.3's schema without them,
 * any table. The first 0.4 build made empty data tables in `postgres` and left the notes in `template1`.
 */
async function holdsNotes(pg: PGlite): Promise<boolean> {
  let hasDataTables = false;
  for (const table of ['document_updates', 'search_index']) {
    const { rows } = await pg.query<{ present: boolean }>(`SELECT to_regclass('public.${table}') IS NOT NULL AS present`);
    if (!rows[0].present) continue;
    hasDataTables = true;
    if ((await pg.query(`SELECT 1 FROM public.${table} LIMIT 1`)).rows.length > 0) return true;
  }
  return !hasDataTables && (await tableCount(pg)) > 0;
}

/**
 * pg_dump's SQL as the bytes it wrote. pgDump itself returns a File, which Chromium can page to disk
 * as plain text, and deletes every line that starts with psql's \restrict, so also from a note. It
 * decodes the dump right before that, which is where this takes the bytes from.
 */
async function pgDumpBytes(pg: PGlite): Promise<Uint8Array<ArrayBuffer>> {
  const { pgDump } = await import('@electric-sql/pglite-tools/pg_dump');
  const { decode } = TextDecoder.prototype;
  let dump: Uint8Array<ArrayBuffer> | undefined;
  TextDecoder.prototype.decode = function (input, options) {
    const text = input instanceof Uint8Array && decode.call(this, input.subarray(0, 40));
    if (!text || !text.startsWith('--\n-- PostgreSQL database dump\n')) return decode.call(this, input, options);
    dump = input as Uint8Array<ArrayBuffer>;
    return '';
  };
  try {
    await pgDump({ pg });
  } finally {
    TextDecoder.prototype.decode = decode;
  }
  if (!dump) throw new Error('pg_dump returned no dump');
  // pg_dump leaves its read-only transaction open. A rollback would also undo pgDump's reset of the search_path.
  await pg.exec('COMMIT');
  return dump;
}

// live queries leave triggers named after the old database's table ids, which are other tables' in a new one.
const DROP_LIVE_TRIGGERS = `
  DO $$ DECLARE f regprocedure; BEGIN
    FOR f IN SELECT oid FROM pg_proc WHERE pronamespace = 'public'::regnamespace AND proname LIKE '\\_notify\\_%' LOOP
      EXECUTE 'DROP FUNCTION ' || f || ' CASCADE';
    END LOOP;
  END $$`;

async function dump(pg: PGlite): Promise<Uint8Array<ArrayBuffer>> {
  await pg.exec(DROP_LIVE_TRIGGERS);
  return pgDumpBytes(pg);
}

export interface OldDatabaseDump extends DumpOrigin {
  /** Null when the database has no tables, so there is nothing to move. */
  sql: Uint8Array<ArrayBuffer> | null;
  /** The old database has PGlite 0.3's tables in `template1`, which are not in the dump. */
  leftBehind: boolean;
}

/** An old database as SQL: Postgres can't open the files of another major version. */
export async function dumpOldDatabase(old: OldDatabase): Promise<OldDatabaseDump> {
  const pg17 = old.dataDir === DATA_DIRS.pg17;
  const main = await readOldDatabase(old, async (pg) => {
    const hasNotes = await holdsNotes(pg);
    const sql = (await tableCount(pg)) > 0 ? await dump(pg) : null;
    // Never counted again for a PostgreSQL 17 database.
    if (!sql || pg17) return { hasNotes, sql, unsynced: [] };
    // After the dump, and only in the copy: an older build's tables may lack what the list reads.
    await initializeSchema(pg);
    return { hasNotes, sql, unsynced: await listUnsyncedChanges(pg) };
  });
  const { fingerprint, unsynced } = main;
  if (!pg17 || old.storedVersion === null) return { sql: main.sql, fingerprint, unsynced, leftBehind: false };
  const template1 = await readOldDatabase(old, async (pg) => ({
    tables: await tableCount(pg),
    sql: !main.hasNotes && (await holdsNotes(pg)) ? await dump(pg) : null,
  }), 'template1');
  if (template1.sql) console.warn("[DB] Moving PGlite 0.3's notes, left in template1");
  return {
    sql: template1.sql ?? main.sql,
    fingerprint,
    unsynced,
    leftBehind: template1.sql === null && template1.tables > 0,
  };
}

/** How many changes in an old database never synced, without the `known` ones, in the state its fingerprint names. */
export function countOldChanges(old: OldDatabase, known: string[]): Promise<{ unsynced: number; fingerprint: string }> {
  return readOldDatabase(old, async (pg) => {
    if ((await tableCount(pg)) === 0) return { unsynced: 0 };
    // Only in the copy: an older build's tables may lack what the count reads.
    await initializeSchema(pg);
    return { unsynced: await countUnsyncedChanges(pg, known) };
  });
}

/**
 * Finding, reading and deleting the databases older builds left (#1731), with fake engines.
 *
 * A retired engine (about 17 MB) must be imported ONLY when its database is there, the right engine and
 * database must be picked, a dump that fails must say so, and a database goes only when nothing in it can
 * be lost. pgliteLegacyDump.test.ts and pgliteMove.test.ts do the same with the real engines.
 *
 * The fakes below answer the three probes the dump makes — table count, relation existence, a row —
 * because "does this database hold anything" has to be decided by ROWS: every '0.4' user has the app's
 * empty schema in `postgres`, whether or not their data was left behind in template1.
 */
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { indexedDbNames, type LocalDatabase } from '../lib/db/localDatabases';
import { locks, resetDevice, storage } from './databaseTabs';

const PG17: LocalDatabase = { engine: 'pg17', encrypted: false };
const PG18: LocalDatabase = { engine: 'pg18', encrypted: false };
const DUMP = '--\n-- PostgreSQL database dump\n';

const mocks = {
  // The engine and the database each data dir was opened with, in order.
  opened: [] as string[],
  dumped: [] as string[],
  v4CreateError: null as Error | null,
  pgDumpError: null as Error | null,
  // What happens to the stored database while an engine loads it.
  duringOpen: async () => {},
  // Per database: public tables, rows in the app's data tables, and whether
  // those data tables exist at all (a v0.3-era schema may not have them).
  tableCounts: { postgres: 3, template1: 0 } as Record<string, number>,
  rowCounts: { postgres: 5, template1: 0 } as Record<string, number>,
  relationsPresent: { postgres: true, template1: true } as Record<string, boolean>,
};

/** A retired engine that answers the dump's probes. */
function fakeEngine(name: string) {
  class FakePGlite {
    static defaultStartParams = [];
    database: string;
    constructor(database = 'postgres') {
      this.database = database;
    }
    static async create({ database }: { database?: string }) {
      await mocks.duringOpen();
      if (name === 'v4' && mocks.v4CreateError) throw mocks.v4CreateError;
      const pg = new FakePGlite(database);
      mocks.opened.push(`${name} ${pg.database}`);
      return pg;
    }
    async query(sql: string) {
      if (sql.includes('pg_tables')) return { rows: [{ count: mocks.tableCounts[this.database] }] };
      if (sql.includes('to_regclass')) return { rows: [{ present: mocks.relationsPresent[this.database] }] };
      return { rows: mocks.rowCounts[this.database] ? [{}] : [] };
    }
    async exec() {}
    async close() {}
  }
  return { PGlite: FakePGlite, IdbFs: class {} };
}

beforeEach(() => {
  resetDevice();
  Object.assign(mocks, {
    opened: [],
    dumped: [],
    v4CreateError: null,
    pgDumpError: null,
    duringOpen: async () => {},
    // An ordinary 0.4 user with notes in `postgres`.
    tableCounts: { postgres: 3, template1: 0 },
    rowCounts: { postgres: 5, template1: 0 },
    relationsPresent: { postgres: true, template1: true },
  });
  vi.resetModules();
  vi.doMock('pglite-v4', () => fakeEngine('v4'));
  vi.doMock('pglite-v5', () => fakeEngine('v5'));
  vi.doMock('@electric-sql/pglite-tools/pg_dump', () => ({
    pgDump: async ({ pg }: { pg: { database: string } }) => {
      if (mocks.pgDumpError) throw mocks.pgDumpError;
      new TextDecoder().decode(new TextEncoder().encode(`${DUMP}-- of ${pg.database}`));
    },
  }));
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.doUnmock('pglite-v4');
  vi.doUnmock('pglite-v5');
  vi.doUnmock('@electric-sql/pglite-tools/pg_dump');
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Writes a file to a database's data dir, as its engine does, and makes the data dir first. */
async function write(database: LocalDatabase, at: number, [name] = indexedDbNames(database)) {
  await new Promise<void>((resolve) => {
    const request = indexedDB.open(name, 21);
    request.onupgradeneeded = () => request.result.createObjectStore('FILE_DATA').createIndex('timestamp', 'timestamp');
    request.onsuccess = () => {
      const tx = request.result.transaction('FILE_DATA', 'readwrite');
      tx.objectStore('FILE_DATA').put({ timestamp: new Date(at), contents: new Uint8Array([at]) }, `${name}/base/1`);
      tx.oncomplete = () => {
        request.result.close();
        resolve();
      };
    };
  });
}

const databases = async () => (await indexedDB.databases()).map(({ name }) => name);
const migrate = () => import('../lib/db/pglite-migrate');

/** Dumps the PostgreSQL 17 database: which of its databases the SQL is of, and whether tables stayed behind. */
async function dump(storedVersion: string | null) {
  const { dumpOldDatabase } = await import('../lib/db/oldEngines');
  const { sql, leftBehind } = await dumpOldDatabase({ dataDir: 'idb://journal-db', storedVersion });
  return { of: sql && new TextDecoder().decode(sql).split('-- of ')[1], leftBehind };
}

/** localStorage that refuses every write (private mode, quota exhausted). */
function stubUnwritableLocalStorage() {
  vi.stubGlobal('localStorage', {
    getItem: () => null,
    setItem: () => {
      throw new Error('QuotaExceededError');
    },
    removeItem: () => {},
  });
}

describe('findOldDatabase', () => {
  it('finds nothing and imports no engine when no old database exists', async () => {
    const { findOldDatabase } = await migrate();
    expect(await findOldDatabase(false)).toBeNull();
    expect(mocks.opened).toEqual([]);
  });

  it('does not leave an empty shell behind when it probes for a missing database', async () => {
    // Older Safari.
    Object.defineProperty(indexedDB, 'databases', { value: undefined, configurable: true });
    const { findOldDatabase } = await migrate();
    expect(await findOldDatabase(false)).toBeNull();
    delete (indexedDB as { databases?: unknown }).databases;
    expect(await databases()).toEqual([]);
  });

  it('finds nothing for a stored 0.4 version with no database', async () => {
    storage.set('journal-pglite-version', '0.4');
    const { findOldDatabase } = await migrate();
    expect(await findOldDatabase(false)).toBeNull();
  });

  it('finds the PostgreSQL 17 database first, while the 0.5 build never finished with it', async () => {
    await write(PG17, 1);
    await write(PG18, 1);
    const { findOldDatabase } = await migrate();
    expect(await findOldDatabase(false)).toEqual(PG17);
    storage.set('journal-pglite-version', '0.5');
    expect(await findOldDatabase(false)).toEqual(PG18);
    // The native app never took notes from it into its encrypted database.
    storage.clear();
    expect(await findOldDatabase(true)).toBeNull();
  });

  it('finds the PostgreSQL 17 database that has no /pglite/ prefix', async () => {
    await write(PG17, 1, ['journal-db']);
    const { findOldDatabase } = await migrate();
    expect(await findOldDatabase(false)).toEqual(PG17);
  });

  it('leaves a deliberately kept PostgreSQL 17 database alone, loading no engine', async () => {
    await write(PG17, 1);
    storage.set('journal-pglite-legacy-kept', 'kept');
    const { findOldDatabase, deleteRetiredDatabase } = await migrate();
    expect(await findOldDatabase(false)).toBeNull();
    await deleteRetiredDatabase(PG17);
    expect(await databases()).toEqual(['/pglite/journal-db']);
    expect(mocks.opened).toEqual([]);
  });
});

describe('dumpOldDatabase', () => {
  it('dumps postgres for an ordinary 0.4 user', async () => {
    await write(PG17, 1);
    expect(await dump('0.4')).toEqual({ of: 'postgres', leftBehind: false });
    expect(mocks.opened).toEqual(['v4 postgres', 'v4 template1']);
  });

  it('dumps template1 for a 0.4 user whose schema is in postgres but data is not', async () => {
    await write(PG17, 1);
    // The field state this exists for: the shipped 0.4 build ran initializeSchema
    // against postgres (4 empty tables) while the v0.3 data stayed in template1. A
    // table-count check would call postgres "populated" and hand back an empty dump.
    mocks.tableCounts = { postgres: 4, template1: 3 };
    mocks.rowCounts = { postgres: 0, template1: 7 };
    expect(await dump('0.4')).toEqual({ of: 'template1', leftBehind: false });
  });

  it('keeps postgres when neither database holds notes but postgres has content', async () => {
    await write(PG17, 1);
    // Folders or app_state only: no notes anywhere, but postgres isn't empty.
    mocks.tableCounts = { postgres: 4, template1: 0 };
    mocks.rowCounts = { postgres: 0, template1: 0 };
    expect(await dump('0.4')).toEqual({ of: 'postgres', leftBehind: false });
  });

  it('dumps a v0.3 data dir with the v0.4 engine opened on template1', async () => {
    await write(PG17, 1);
    // A v0.3 schema predates the app's current data tables. Both engines are
    // Postgres 17, and v0.3 stored user tables in template1.
    mocks.tableCounts = { postgres: 0, template1: 3 };
    mocks.relationsPresent = { postgres: false, template1: false };
    expect(await dump(null)).toEqual({ of: 'template1', leftBehind: false });
    expect(mocks.opened).toEqual(['v4 template1']);
  });

  it('says when template1 still holds v0.3-era tables that are not in the dump', async () => {
    await write(PG17, 1);
    mocks.tableCounts = { postgres: 3, template1: 2 };
    expect(await dump('0.4')).toEqual({ of: 'postgres', leftBehind: true });
  });

  it('dumps nothing of an empty database', async () => {
    await write(PG17, 1);
    mocks.tableCounts = { postgres: 0, template1: 0 };
    mocks.rowCounts = { postgres: 0, template1: 0 };
    expect(await dump('0.4')).toEqual({ of: null, leftBehind: false });
  });

  it('fails, rather than dump nothing, when pg_dump fails', async () => {
    await write(PG17, 1);
    mocks.pgDumpError = new Error('simulated pg_dump failure');
    await expect(dump('0.4')).rejects.toThrow('simulated pg_dump failure');
  });

  it('fails when the check of template1 fails: its tables could be left behind unseen', async () => {
    await write(PG17, 1);
    mocks.duringOpen = async () => {
      if (mocks.opened.length === 1) throw new Error('simulated storage failure');
    };
    await expect(dump('0.4')).rejects.toThrow('simulated storage failure');
  });

  it('falls back to the 0.5 engine when the 0.4 engine refuses a PostgreSQL 18 dir', async () => {
    await write(PG17, 1);
    mocks.v4CreateError = new Error('PGlite failed to initialize properly');
    expect(await dump('0.4')).toEqual({ of: 'postgres', leftBehind: false });
    expect(mocks.opened).toEqual(['v5 postgres', 'v5 template1']);
  });

  it('does not fall back to the 0.5 engine on other errors', async () => {
    await write(PG17, 1);
    mocks.v4CreateError = new Error('simulated storage failure');
    await expect(dump('0.4')).rejects.toThrow('simulated storage failure');
    expect(mocks.opened).toEqual([]);
  });

  it('gives up on a database that another tab keeps changing, rather than dump a mix of two states', async () => {
    await write(PG17, 1);
    let at = 1;
    mocks.duringOpen = () => write(PG17, ++at);
    await expect(dump('0.4')).rejects.toThrow('kept changing');
  });
});

describe('deleteRetiredDatabase', () => {
  /** A PostgreSQL 18 database this device is done with. */
  async function retire() {
    const { databaseFingerprint } = await import('../lib/db/localDatabases');
    const functions = await migrate();
    await write(PG18, 1);
    functions.setRetiredState(PG18, await databaseFingerprint(PG18));
    return functions;
  }

  it('deletes a database nothing was written to since', async () => {
    const { deleteRetiredDatabase, retiredState } = await retire();
    await deleteRetiredDatabase(PG18);
    expect(await databases()).toEqual([]);
    expect(retiredState(PG18)).toBeNull();
  });

  it('keeps one this device is not done with: an absent note is not permission to delete', async () => {
    await write(PG18, 1);
    const { deleteRetiredDatabase } = await migrate();
    await deleteRetiredDatabase(PG18);
    expect(await databases()).toEqual(['/pglite/journal-db-pg18']);
  });

  it('keeps one that was written to since', async () => {
    const { deleteRetiredDatabase } = await retire();
    await write(PG18, 2);
    await deleteRetiredDatabase(PG18);
    expect(await databases()).toEqual(['/pglite/journal-db-pg18']);
  });

  it('keeps one a tab of the old build has open', async () => {
    const { deleteRetiredDatabase } = await retire();
    void locks.request('pglite-election-lock:journal-pglite-pg18', () => new Promise(() => {}));
    await deleteRetiredDatabase(PG18);
    expect(await databases()).toEqual(['/pglite/journal-db-pg18']);
  });

  it('keeps it at every launch when the note could not be written', async () => {
    await write(PG18, 1);
    stubUnwritableLocalStorage();
    const { deleteRetiredDatabase, setRetiredState } = await migrate();
    setRetiredState(PG18, 'a fingerprint');
    await deleteRetiredDatabase(PG18);
    expect(await databases()).toEqual(['/pglite/journal-db-pg18']);
  });
});

describe('storage flags', () => {
  it('reports a failed keep or skip instead of pretending it stuck', async () => {
    const { preserveLegacyDatabase, skipLegacyMigration } = await migrate();
    stubUnwritableLocalStorage();

    expect(preserveLegacyDatabase()).toBe(false);
    expect(skipLegacyMigration()).toBe(false);
  });

  it('survives a localStorage that throws on every access', async () => {
    const { getStoredPGliteVersion, setStoredPGliteVersion, legacyMigrationSkipped, movesKeepStopping, noteMoveStarted } = await migrate();
    vi.stubGlobal('localStorage', {
      getItem: () => {
        throw new Error('SecurityError');
      },
      setItem: () => {
        throw new Error('SecurityError');
      },
      removeItem: () => {},
    });

    // Safari private mode would otherwise fail the boot on every launch.
    expect(getStoredPGliteVersion()).toBeNull();
    expect(setStoredPGliteVersion('0.6')).toBe(false);
    expect(legacyMigrationSkipped()).toBe(false);
    noteMoveStarted();
    expect(movesKeepStopping()).toBe(false);
  });

  it('round-trips the skip flag', async () => {
    const { skipLegacyMigration, legacyMigrationSkipped } = await migrate();

    expect(legacyMigrationSkipped()).toBe(false);
    expect(skipLegacyMigration()).toBe(true);
    expect(legacyMigrationSkipped()).toBe(true);
  });
});

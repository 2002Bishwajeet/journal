/**
 * What a launch does with the databases on the device (pglite.ts): which it opens, moves, syncs first or
 * deletes, and in which order.
 *
 * The dangerous failures are deleting an old database when its data did not actually land in the new
 * one, opening an empty database while an old one holds data, and leaving workers running behind a
 * failed boot. These tests drive getDatabase over fake IndexedDB databases, with fake engines behind the
 * workers, recording the order of the steps that matter. pgliteMove.test.ts has the real engines.
 */
import 'fake-indexeddb/auto';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DATA_DIRS, databaseFingerprint, indexedDbNames, type Engine, type LocalDatabase } from '../lib/db/localDatabases';
import { FakeLocks } from './databaseTabs';

type Kind = `${Engine} ${'plain' | 'encrypted'}`;

const PG19: LocalDatabase = { engine: 'pg19', encrypted: false };
const PG18: LocalDatabase = { engine: 'pg18', encrypted: false };
const PG17: LocalDatabase = { engine: 'pg17', encrypted: false };

const mocks = {
  events: [] as string[],
  workerOptions: [] as Array<Record<string, unknown>>,
  worker: null as EventTarget | null,
  marks: [] as Array<{ step: string; startTime?: number }>,
  dumpError: null as Error | null,
  restoreError: null as Error | null,
  schemaError: null as Error | null,
  // PGlite 0.3's tables in template1, which the dump doesn't have.
  leftBehind: false,
  // The databases with tables, and the fingerprint the restore left in them.
  tables: new Map<Kind, string | null>(),
  // What an engine fails to open a database with.
  openError: {} as Partial<Record<Kind, string>>,
  // The changes in a database that never synced.
  unsynced: {} as Partial<Record<Kind, number | 'unreadable'>>,
  // The desktop app's database_key answer (#1361).
  keyAnswer: { key: Array<number>(32).fill(7) } as { key: number[] } | { passphrase: number[] } | 'missing',
  // What idb-keyval holds under the query cache's key: a sealed one is bytes.
  queryCache: undefined as unknown,
  // The worker wins the leader election before PGliteWorker.create resolves (#1446).
  leaderBeforeCreate: false,
};

const kindOf = ({ engine, encrypted }: LocalDatabase): Kind => `${engine} ${encrypted ? 'encrypted' : 'plain'}`;

/** The database a worker is asked for. */
const databaseOf = ({ dataDir, key }: { dataDir?: string; key?: CryptoKey }, old: boolean): LocalDatabase =>
  key ? { engine: old ? 'pg18' : 'pg19', encrypted: true } : { engine: (Object.keys(DATA_DIRS) as Engine[]).find((engine) => DATA_DIRS[engine] === dataDir)!, encrypted: false };

/** Leaves a database on the device, as its engine does. */
async function leave(database: LocalDatabase, unsynced: number | 'unreadable' = 0) {
  mocks.unsynced[kindOf(database)] ??= unsynced;
  for (const name of indexedDbNames(database).slice(0, database.encrypted ? 2 : 1)) {
    await new Promise<void>((resolve) => {
      const request = indexedDB.open(name, 21);
      request.onupgradeneeded = () => {
        if (database.encrypted) request.result.createObjectStore('kv').put(new Uint8Array([1]), 2);
        else request.result.createObjectStore('FILE_DATA').createIndex('timestamp', 'timestamp');
      };
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
    });
  }
}

/** The databases on the device. */
const present = async () => (await indexedDB.databases()).map(({ name }) => name);

/** Fake PGliteWorker instance. */
function fakeDb(kind: Kind) {
  // A worker whose engine couldn't open its store never answers a query.
  const answer = async <T>(rows: T[]) => (mocks.openError[kind] ? new Promise<never>(() => {}) : { rows });
  return {
    exec: async (sql: string) => {
      await answer([]);
      // initializeSchema's first statement — the seam for a post-worker failure.
      if (sql.includes('schema_meta')) {
        if (mocks.schemaError) throw mocks.schemaError;
        mocks.events.push(`schema:${kind}`);
        if (!mocks.tables.has(kind)) mocks.tables.set(kind, null);
      }
      return [];
    },
    query: async (sql: string) => {
      if (sql.includes('AS change')) {
        if (mocks.unsynced[kind] === 'unreadable') throw new Error('simulated unreadable database');
        return answer(Array.from({ length: mocks.unsynced[kind] ?? 0 }, (_, i) => ({ change: `change ${i}` })));
      }
      if (sql.includes('AS restored')) return answer([{ complete: mocks.tables.has(kind), restored: mocks.tables.get(kind) != null }]);
      if (sql.startsWith('SELECT fingerprint')) return answer([{ fingerprint: mocks.tables.get(kind), unsynced: [] }]);
      return answer([]);
    },
    close: async () => void mocks.events.push('close'),
    waitReady: Promise.resolve(),
  };
}

interface Job {
  type: string;
  dataDir?: string;
  key?: CryptoKey;
  fingerprint: string;
}

/** A database worker, whose engine runs a move's jobs. */
class FakeWorker extends EventTarget {
  readonly engines: 'old' | 'live';

  constructor(url: URL) {
    super();
    this.engines = url.pathname.endsWith('pglite-old-worker.ts') ? 'old' : 'live';
    mocks.events.push(`start:${this.engines}`);
  }

  terminate() {
    mocks.events.push(`stop:${this.engines}`);
  }

  postMessage(job: Job) {
    mocks.events.push(job.type);
    if (job.type === 'journal-flush') return;
    this.#run(job).then(
      (result) => this.#post({ type: 'journal-job-done', result }),
      (error: Error) => this.#post({ type: 'journal-job-error', name: error.name, message: error.message }),
    );
  }

  #post(data: object) {
    this.dispatchEvent(new MessageEvent('message', { data }));
  }

  async #run(job: Job): Promise<unknown> {
    const database = databaseOf(job, this.engines === 'old');
    const kind = kindOf(database);
    const openError = mocks.openError[kind];
    if (openError) throw Object.assign(new Error('simulated open failure'), { name: openError });
    if (job.type === 'journal-restore') {
      if (mocks.restoreError) throw mocks.restoreError;
      await leave(database);
      mocks.tables.set(kind, job.fingerprint);
      return undefined;
    }
    const fingerprint = await databaseFingerprint(database);
    if (job.type === 'journal-dump') {
      if (mocks.dumpError) throw mocks.dumpError;
      return { sql: new Uint8Array([1]), fingerprint, unsynced: [], leftBehind: mocks.leftBehind };
    }
    if (mocks.unsynced[kind] === 'unreadable') throw new Error('simulated unreadable database');
    return { unsynced: mocks.unsynced[kind], fingerprint };
  }
}

async function loadDatabaseModule() {
  vi.resetModules();
  vi.doMock('@electric-sql/pglite/worker', () => ({
    PGliteWorker: {
      create: async (worker: FakeWorker, options: Record<string, unknown>) => {
        mocks.worker = worker;
        mocks.workerOptions.push(options);
        const database = databaseOf(options, worker.engines === 'old');
        const openError = mocks.openError[kindOf(database)];
        if (openError) {
          const data = { type: 'journal-open-error', name: openError, message: 'simulated open failure' };
          setTimeout(() => worker.dispatchEvent(new MessageEvent('message', { data })));
        } else {
          await leave(database);
        }
        if (mocks.leaderBeforeCreate) worker.dispatchEvent(new MessageEvent('message', { data: { type: 'leader-now' } }));
        return fakeDb(kindOf(database));
      },
    },
  }));
  vi.doMock('@electric-sql/pglite/live', () => ({ live: {} }));
  vi.doMock('../lib/bootProgress', () => ({
    reportBootPhase: () => {},
    reportBootError: () => void mocks.events.push('boot-error'),
    clearBootError: () => {},
    markBoot: (step: string, startTime?: number) => void mocks.marks.push({ step, startTime }),
    startOpenProgress: () => void mocks.events.push('open-start'),
    reportOpenProgress: (done: number, total: number) => void mocks.events.push(`open-progress:${done}/${total}`),
    finishOpenProgress: () => void mocks.events.push('open-finish'),
    reportDatabaseUpdate: (percent: number | null) => void mocks.events.push(`update:${percent}`),
  }));
  vi.doMock('../lib/homebase', () => ({ MAIN_FOLDER_ID: '06cf9262-4eae-4276-b0d1-8ca3cf5be6f4' }));
  vi.doMock('@tauri-apps/api/core', () => ({
    invoke: async (command: string) => {
      mocks.events.push(`invoke:${command}`);
      if (command.endsWith('reset_database_key')) mocks.keyAnswer = { key: Array<number>(32).fill(8) };
      if (command.endsWith('set_app_lock')) return null;
      return mocks.keyAnswer;
    },
  }));
  vi.doMock('pglite-cipher', async (importOriginal) => {
    mocks.events.push('cipher-loaded');
    return importOriginal();
  });
  vi.doMock('idb-keyval', () => ({
    get: async () => mocks.queryCache,
    del: async (key: string) => void mocks.events.push(`idb-delete:${key}`),
  }));
  return import('../lib/db/pglite');
}

const VERSION_KEY = 'journal-pglite-version';
const RETIRED_KEY = 'journal-pglite-retired';
const stamped = () => mocks.events.some((event) => event.startsWith('stamp'));
const deleted = () => mocks.events.filter((event) => event.startsWith('delete:')).map((event) => event.slice(7));
const count = (event: string) => mocks.events.filter((e) => e === event).length;
/** Long enough for a fire-and-forget delete to be done. */
const settle = () => new Promise((resolve) => setTimeout(resolve, 20));

// The page's window and document, which this node test environment doesn't have: pglite.ts listens on them.
let page = new EventTarget();
let doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
let locks = new FakeLocks();
// The device's localStorage.
let items = new Map<string, string>();

beforeEach(() => {
  Object.assign(mocks, {
    events: [],
    workerOptions: [],
    worker: null,
    marks: [],
    dumpError: null,
    restoreError: null,
    schemaError: null,
    leftBehind: false,
    tables: new Map(),
    openError: {},
    unsynced: {},
    keyAnswer: { key: Array<number>(32).fill(7) },
    queryCache: undefined,
    leaderBeforeCreate: false,
  });
  globalThis.indexedDB = new IDBFactory();
  const { deleteDatabase } = IDBFactory.prototype;
  vi.spyOn(indexedDB, 'deleteDatabase').mockImplementation((name) => {
    mocks.events.push(`delete:${name}`);
    return deleteDatabase.call(indexedDB, name);
  });
  items = new Map();
  vi.stubGlobal('localStorage', {
    get length() { return items.size; },
    key: (i: number) => [...items.keys()][i] ?? null,
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => {
      if (key === VERSION_KEY) mocks.events.push(`stamp:${value}`);
      items.set(key, value);
    },
    removeItem: (key: string) => void items.delete(key),
  });
  // loadDatabaseKey reads the app-lock flag from sessionStorage, which older Node versions lack.
  vi.stubGlobal('sessionStorage', { getItem: () => null });
  // pglite.ts constructs a Worker before PGliteWorker.create sees it.
  page = new EventTarget();
  vi.stubGlobal('addEventListener', page.addEventListener.bind(page));
  vi.stubGlobal('removeEventListener', page.removeEventListener.bind(page));
  doc = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  vi.stubGlobal('document', doc);
  vi.stubGlobal('Worker', FakeWorker);
  locks = new FakeLocks();
  vi.stubGlobal('navigator', { locks });
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'warn').mockImplementation(() => {});
});

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

/** Opens the database as the next launch does. */
async function launch() {
  mocks.events.length = 0;
  mocks.workerOptions.length = 0;
  const app = await loadDatabaseModule();
  await app.getDatabase();
  await settle();
  return app;
}

describe('initDatabase, moving the PostgreSQL 17 database an older build left', () => {
  beforeEach(async () => {
    items.set(VERSION_KEY, '0.4');
    await leave(PG17);
  });

  it('stamps the version only after the restore, and deletes the old database at a later launch', async () => {
    await launch();
    expect(mocks.events.indexOf('journal-restore')).toBeGreaterThan(-1);
    expect(mocks.events.indexOf('journal-restore')).toBeLessThan(mocks.events.indexOf('stamp:0.6'));
    expect(await present()).toContain('/pglite/journal-db');

    await launch();
    expect(deleted()).toEqual(['/pglite/journal-db', 'journal-db']);
    expect(await present()).toEqual(['/pglite/journal-db-pg19']);
  });

  it('keeps the old database when it has tables that are not in the dump', async () => {
    mocks.leftBehind = true;
    await launch();
    expect(items.get('journal-pglite-legacy-kept')).toBe('kept');
    // For a launch that is cut short before that.
    expect(mocks.tables.get('pg19 plain')).toBe('');

    await launch();
    expect(deleted()).toEqual([]);
  });

  it('keeps it too when the move was cut short before that was noted', async () => {
    await leave(PG19);
    mocks.tables.set('pg19 plain', '');
    await launch();
    expect(items.get('journal-pglite-legacy-kept')).toBe('kept');
    expect(mocks.events).not.toContain('journal-dump');
    await launch();
    expect(deleted()).toEqual([]);
  });

  it.each([
    ['dump', 'dumpError'],
    ['restore', 'restoreError'],
  ] as const)('opens the old database instead of an empty one when the %s fails, and moves it at the next launch', async (_, error) => {
    mocks[error] = new Error('simulated failure');
    await launch();
    expect(mocks.workerOptions).toEqual([expect.objectContaining({ dataDir: DATA_DIRS.pg17, storedVersion: '0.4', id: 'journal-pglite-pg17' })]);
    expect(stamped()).toBe(false);
    expect(items.has(RETIRED_KEY)).toBe(false);
    expect(await present()).toEqual(['/pglite/journal-db']);
    expect(mocks.events).not.toContain('boot-error');

    mocks[error] = null;
    await launch();
    expect(mocks.workerOptions).toEqual([expect.objectContaining({ dataDir: DATA_DIRS.pg19 })]);
  });

  it('rejects instead of booting an empty database when the old one cannot be opened either', async () => {
    mocks.dumpError = new Error('simulated dump failure');
    mocks.openError['pg17 plain'] = 'Error';
    const { getDatabase } = await loadDatabaseModule();

    await expect(getDatabase()).rejects.toMatchObject({ name: 'LegacyMigrationError' });

    expect(stamped()).toBe(false);
    expect(await present()).toEqual(['/pglite/journal-db']);
    // The failure is published for the boot error screen.
    expect(mocks.events).toContain('boot-error');
  });

  it('boots normally when there is no old database to move', async () => {
    globalThis.indexedDB = new IDBFactory();
    await launch();

    expect(mocks.events.filter((event) => event.startsWith('start:'))).toEqual(['start:live']);
    expect(mocks.events.some((event) => event.startsWith('update:'))).toBe(false);
    expect(mocks.events).toContain('stamp:0.6');
  });

  it('skips a second restore when the new database already has the data', async () => {
    await leave(PG19);
    mocks.tables.set('pg19 plain', await databaseFingerprint(PG17));
    await launch();

    // The dump is never replayed over data the new database already has...
    expect(mocks.events).not.toContain('journal-dump');
    // ...but the stamp and the delete of the old one still get finished.
    expect(mocks.events).toContain('stamp:0.6');
    expect(deleted()).toContain('/pglite/journal-db');
  });

  it('stops the old engine before it starts the new one, and shows the update until the database is open', async () => {
    await launch();
    expect(mocks.events.filter((event) => /^(start|stop|update|journal|schema)/.test(event))).toEqual([
      'update:0', 'start:old', 'journal-dump', 'stop:old', 'update:50',
      'start:live', 'journal-restore', 'stop:live',
      'start:live', 'schema:pg19 plain', 'update:null',
    ]);
  });

  it('retries the delete at a later launch while another tab has the old database open', async () => {
    await launch();
    let closeOtherTab = () => {};
    void locks.request('pglite-election-lock:journal-pglite-pg17', () => new Promise<void>((resolve) => (closeOtherTab = resolve)));
    await launch();
    expect(deleted()).toEqual([]);

    closeOtherTab();
    await launch();
    expect(deleted()).toContain('/pglite/journal-db');
  });
});

describe('failed boots', () => {
  /** A database that can be neither moved nor opened. */
  async function leaveUnopenable() {
    await leave(PG17);
    mocks.openError['pg17 plain'] = 'Error';
  }

  it('caches a failed boot instead of re-running the move for every caller', async () => {
    await leaveUnopenable();
    const { getDatabase, retryDatabase } = await loadDatabaseModule();

    await expect(getDatabase()).rejects.toThrow('could not be moved');
    await expect(getDatabase()).rejects.toThrow('could not be moved');
    await expect(getDatabase()).rejects.toThrow('could not be moved');

    // Query hooks, live subscriptions and tab hooks all call getDatabase(); only
    // the first attempt may load the old engine.
    expect(count('journal-dump')).toBe(1);

    // Retry is the one caller that starts a new attempt.
    await expect(retryDatabase()).rejects.toThrow('could not be moved');
    expect(count('journal-dump')).toBe(2);
  });

  it('closes the worker when schema setup fails, instead of leaking it', async () => {
    mocks.schemaError = new Error('simulated schema failure');
    const { getDatabase } = await loadDatabaseModule();

    await expect(getDatabase()).rejects.toThrow('simulated schema failure');

    // A live worker would keep the leader lock and fight the next attempt.
    expect(mocks.events).toContain('close');
  });

  it('closes the previous database before a retry opens another worker', async () => {
    const { getDatabase, retryDatabase } = await loadDatabaseModule();
    await getDatabase();
    expect(mocks.events).not.toContain('close');

    await retryDatabase();

    expect(mocks.events).toContain('close');
  });

  it('shares one attempt between concurrent retries', async () => {
    await leaveUnopenable();
    const { getDatabase, retryDatabase } = await loadDatabaseModule();
    await expect(getDatabase()).rejects.toThrow('could not be moved');

    const results = await Promise.allSettled([retryDatabase(), retryDatabase()]);

    expect(results.every((r) => r.status === 'rejected')).toBe(true);
    // One initial attempt plus one shared retry, not one per caller.
    expect(count('journal-dump')).toBe(2);
  });
});

describe('moving with other tabs open', () => {
  it('lets only one of two concurrently booting tabs move the database', async () => {
    await leave(PG18);
    // Two tabs: two module instances on one device.
    const tabA = await loadDatabaseModule();
    const tabB = await loadDatabaseModule();

    await Promise.all([tabA.getDatabase(), tabB.getDatabase()]);

    expect(count('journal-dump')).toBe(1);
    expect(mocks.workerOptions.map(({ dataDir }) => dataDir)).toEqual([DATA_DIRS.pg19, DATA_DIRS.pg19]);
    // Neither is a later launch.
    await settle();
    expect(await present()).toContain('/pglite/journal-db-pg18');
  });

  it('waits for the tab that moves the database, showing the update, then boots normally', async () => {
    await leave(PG18);
    const { getDatabase } = await loadDatabaseModule();
    let finish = () => {};
    void locks.request('journal-db-migrate', () => new Promise<void>((resolve) => (finish = resolve)));

    const opened = getDatabase();
    await vi.waitFor(() => expect(mocks.events).toEqual(['update:0']));
    await leave(PG19);
    mocks.tables.set('pg19 plain', await databaseFingerprint(PG18));
    finish();
    await opened;

    expect(mocks.events).not.toContain('journal-dump');
    expect(mocks.events).toContain('update:null');
    expect(mocks.workerOptions).toHaveLength(1);
  });

  it('never waits on the lock on an already-moved boot', async () => {
    await leave(PG19);
    items.set(VERSION_KEY, '0.6');
    void locks.request('journal-db-migrate', () => new Promise(() => {}));

    await launch();

    expect(mocks.workerOptions).toHaveLength(1);
  });
});

describe('opting out of the legacy data', () => {
  beforeEach(async () => {
    items.set(VERSION_KEY, '0.4');
    await leave(PG17);
    mocks.openError['pg17 plain'] = 'Error';
  });

  it('records the choice and boots empty without stamping the version', async () => {
    const { getDatabase, bootWithoutLegacyData } = await loadDatabaseModule();
    await expect(getDatabase()).rejects.toThrow('could not be moved');

    await expect(bootWithoutLegacyData()).resolves.toBeDefined();

    expect(items.get('journal-pglite-legacy-kept')).toBe('kept');
    expect(items.get('journal-pglite-skip-legacy')).toBe('skipped');
    // Stamping would make this look like a finished move and let a later
    // launch delete the data we just promised to keep.
    expect(stamped()).toBe(false);
    await settle();
    expect(await present()).toContain('/pglite/journal-db');
  });

  it('changes nothing when the choice cannot be persisted', async () => {
    const { getDatabase, bootWithoutLegacyData } = await loadDatabaseModule();
    await expect(getDatabase()).rejects.toThrow('could not be moved');
    localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };

    await expect(bootWithoutLegacyData()).rejects.toThrow(/storage settings/);

    // Acting on a choice we can't remember would strand the data next launch.
    expect(items.has('journal-pglite-skip-legacy')).toBe(false);
    expect(stamped()).toBe(false);
  });

  it('boots straight past the move once the skip is recorded', async () => {
    items.set('journal-pglite-skip-legacy', 'skipped');
    await launch();

    // No engine work, and the stamp stays at '0.4' so the legacy data is still
    // recognisably unmoved.
    expect(mocks.events).not.toContain('journal-dump');
    expect(stamped()).toBe(false);
    expect(await present()).toContain('/pglite/journal-db');
  });
});

describe('leaving the page (#806)', () => {
  it('stops the worker when Safari caches the page, and reloads the page if it comes back', async () => {
    const pageEvent = (type: string, persisted: boolean) => page.dispatchEvent(Object.assign(new Event(type), { persisted }));
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    const { getDatabase } = await loadDatabaseModule();
    await getDatabase();

    // A page that is unloaded, not cached, keeps its worker until the browser ends it.
    pageEvent('pagehide', false);
    expect(mocks.events).not.toContain('stop:live');

    // A cached page's worker would keep the election lock the next page's worker waits for.
    pageEvent('pagehide', true);
    expect(mocks.events).toContain('stop:live');
    expect(reload).not.toHaveBeenCalled();

    // Shown again from the cache, the page has no database, so it loads again.
    pageEvent('pageshow', true);
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('a page in the background (#1006)', () => {
  it('flushes when the page is hidden, stops the worker when it is frozen, and reloads it when it resumes', async () => {
    const reload = vi.fn();
    vi.stubGlobal('location', { reload });
    const { getDatabase } = await loadDatabaseModule();
    await getDatabase();

    doc.dispatchEvent(new Event('visibilitychange'));
    expect(mocks.events).not.toContain('journal-flush');

    // Hidden, the page can still run: write what relaxed durability has not flushed yet.
    doc.visibilityState = 'hidden';
    doc.dispatchEvent(new Event('visibilitychange'));
    expect(mocks.events).toContain('journal-flush');
    expect(mocks.events).not.toContain('stop:live');

    // A frozen worker would keep the election lock the next launch's worker waits for.
    doc.dispatchEvent(new Event('freeze'));
    expect(mocks.events).toContain('stop:live');
    expect(reload).not.toHaveBeenCalled();

    // Resumed, the page has no database, so it loads again.
    doc.dispatchEvent(new Event('resume'));
    expect(reload).toHaveBeenCalledTimes(1);
  });
});

describe('boot timing (#901)', () => {
  it("records the database worker's marks on the page's clock", async () => {
    const { getDatabase } = await loadDatabaseModule();
    await getDatabase();

    // The worker's time is absolute: its clock starts later than the page's.
    const at = performance.timeOrigin + 1234;
    mocks.worker!.dispatchEvent(new MessageEvent('message', { data: { type: 'journal-boot-mark', step: 'db-idb-loaded', at } }));
    mocks.worker!.dispatchEvent(new MessageEvent('message', { data: { type: 'leader-now' } }));

    expect(mocks.marks.filter((m) => m.startTime !== undefined)).toEqual([{ step: 'db-idb-loaded', startTime: 1234 }]);
  });

  it('marks the leader election when the worker wins it before PGliteWorker listens for it (#1446)', async () => {
    mocks.leaderBeforeCreate = true;
    const { getDatabase } = await loadDatabaseModule();
    await getDatabase();

    expect(mocks.marks.filter((m) => m.step === 'db-leader')).toHaveLength(1);
  });
});

describe('desktop app encryption (#1361)', () => {
  const onDesktop = () => vi.stubGlobal('window', { __JOURNAL_NATIVE__: { platform: 'macos' }, __TAURI_INTERNALS__: {} });

  it('never asks for a key or loads pglite-cipher on the web', async () => {
    const { getDatabase } = await loadDatabaseModule();

    await getDatabase();

    expect(mocks.workerOptions[0].dataDir).toBe(DATA_DIRS.pg19);
    expect(mocks.workerOptions[0].key).toBeUndefined();
    expect(mocks.events.some((event) => event.startsWith('invoke:'))).toBe(false);
    expect(mocks.events).not.toContain('cipher-loaded');
  });

  it('stays plain when only the platform is faked, without Tauri (the e2e platform specs)', async () => {
    vi.stubGlobal('window', { __JOURNAL_NATIVE__: { platform: 'macos' } });
    const { getDatabase } = await loadDatabaseModule();

    await getDatabase();

    expect(mocks.workerOptions[0].dataDir).toBe(DATA_DIRS.pg19);
    expect(mocks.events.some((event) => event.startsWith('invoke:'))).toBe(false);
  });

  it.each(['0.4', '0.5'])(
    'opens the encrypted store with the keychain key and leaves the plain databases alone (stamp %s)',
    async (stamp) => {
      onDesktop();
      items.set(VERSION_KEY, stamp);
      const { getDatabase } = await loadDatabaseModule();

      await getDatabase();

      expect(mocks.events).toContain('invoke:plugin:journal-db-key|database_key');
      const { key, dataDir } = mocks.workerOptions[0] as { key: CryptoKey; dataDir?: string };
      expect(dataDir).toBeUndefined();
      expect(key).toBeInstanceOf(CryptoKey);
      expect(key.extractable).toBe(false);
      expect([...key.usages].sort()).toEqual(['unwrapKey', 'wrapKey']);
      // Nothing plain is moved or stamped: older native builds' data is #1362's.
      expect(mocks.events).not.toContain('journal-dump');
      expect(stamped()).toBe(false);
    },
  );

  it.each(['ios'])('opens the encrypted store with the %s keychain key, as the desktop does (#1364)', async (platform) => {
    vi.stubGlobal('window', { __JOURNAL_NATIVE__: { platform }, __TAURI_INTERNALS__: {} });
    const { getDatabase } = await loadDatabaseModule();

    await getDatabase();

    expect(mocks.events).toContain('invoke:plugin:journal-db-key|database_key');
    const { key, dataDir } = mocks.workerOptions[0] as { key: CryptoKey; dataDir?: string };
    expect(dataDir).toBeUndefined();
    expect(key).toBeInstanceOf(CryptoKey);
  });

  it.each([
    ['android', true],
    ['ios', false],
    ['macos', false],
  ])("relays the encrypted open's progress to the splash on %s only (#1365)", async (platform, relayed) => {
    vi.stubGlobal('window', { __JOURNAL_NATIVE__: { platform }, __TAURI_INTERNALS__: {} });
    // Android, not opted in, opens one only for the changes the store it left still has to send (#1435).
    if (platform === 'android') await leave({ engine: 'pg18', encrypted: true }, 1);
    const { getDatabase } = await loadDatabaseModule();
    await getDatabase();

    mocks.worker!.dispatchEvent(new MessageEvent('message', { data: { type: 'journal-open-progress', done: 3, total: 9 } }));

    expect(mocks.events.includes('open-start')).toBe(relayed);
    expect(mocks.events.includes('open-progress:3/9')).toBe(relayed);
  });

  it('fails the boot without opening a database when the key is missing', async () => {
    onDesktop();
    mocks.keyAnswer = 'missing';
    const { getDatabase } = await loadDatabaseModule();

    await expect(getDatabase()).rejects.toThrow('missing from the system keychain');

    expect(mocks.workerOptions).toEqual([]);
    expect(mocks.events).toContain('boot-error');
  });
});

describe('desktop recovery and the plain database an older build left (#1362)', () => {
  const onDesktop = () => vi.stubGlobal('window', { __JOURNAL_NATIVE__: { platform: 'macos' }, __TAURI_INTERNALS__: {} });
  const PLAIN = 'delete:/pglite/journal-db-pg18';
  const LEGACY = 'delete:/pglite/journal-db';

  type Key = 'present' | 'missing' | 'corrupt';
  type Outcome = 'open encrypted' | 'open plain to sync it' | 'reset prompt';

  // key × leftover plain database (none / 0 unsynced changes / > 0) → what the boot does.
  const table: Array<[Key, number | null, Outcome, boolean]> = [
    ['present', null, 'open encrypted', false],
    ['present', 0, 'open encrypted', true],
    ['present', 3, 'open plain to sync it', false],
    ['missing', null, 'reset prompt', false],
    ['missing', 0, 'reset prompt', false],
    ['missing', 3, 'open plain to sync it', false],
    ['corrupt', null, 'reset prompt', false],
    ['corrupt', 0, 'reset prompt', false],
    ['corrupt', 3, 'open plain to sync it', false],
  ];

  it.each(table)('key %s, leftover with %s unsynced changes: %s (deletes the plain database: %s)', async (key, unsynced, outcome, deletes) => {
    onDesktop();
    if (unsynced !== null) await leave(PG18, unsynced);
    if (key === 'missing') mocks.keyAnswer = 'missing';
    if (key === 'corrupt') mocks.openError['pg19 encrypted'] = 'CorruptStoreError';
    const { getDatabase, isLeftoverSession } = await loadDatabaseModule();

    if (outcome === 'reset prompt') {
      // The boot error screen offers the reset for exactly these two errors.
      const error = await getDatabase().catch((err: Error) => err);
      expect(error).toBeInstanceOf(Error);
      expect((error as Error).name).toBe(key === 'missing' ? 'DatabaseKeyMissingError' : 'CorruptStoreError');
      expect(mocks.events).toContain('boot-error');
      // Never reset on its own.
      expect(mocks.events.some((event) => event.includes('reset_database_key') || event.startsWith('delete:'))).toBe(false);
    } else {
      await getDatabase();
      const last = mocks.workerOptions.at(-1) as { key?: CryptoKey; dataDir?: string };
      if (outcome === 'open encrypted') {
        expect(last.key).toBeInstanceOf(CryptoKey);
        expect(isLeftoverSession()).toBe(false);
      } else {
        expect(last.dataDir).toBe(DATA_DIRS.pg18);
        expect(isLeftoverSession()).toBe(true);
        // The plain database's changes are synced from it, never copied: the key isn't even read.
        expect(mocks.events.some((event) => event.startsWith('invoke:'))).toBe(false);
      }
    }

    await settle();
    expect(mocks.events.includes(PLAIN)).toBe(deletes);
    // Deleted only once the encrypted database is open.
    if (deletes) expect(mocks.events.indexOf('schema:pg19 encrypted')).toBeLessThan(mocks.events.indexOf(PLAIN));
  });

  it('deletes the PG17 database unread once the encrypted one is open, without touching it first', async () => {
    onDesktop();
    await leave(PG17);
    const { getDatabase } = await loadDatabaseModule();

    await getDatabase();
    await settle();

    expect(mocks.events).toContain(LEGACY);
    expect(mocks.events).not.toContain('start:old');
    expect(mocks.events.indexOf('schema:pg19 encrypted')).toBeLessThan(mocks.events.indexOf(LEGACY));
  });

  it('leaves the PG17 database alone when there is none, and for a failed boot', async () => {
    onDesktop();
    const { getDatabase } = await loadDatabaseModule();
    await getDatabase();
    await settle();
    expect(mocks.events).not.toContain(LEGACY);

    await leave(PG17);
    mocks.keyAnswer = 'missing';
    mocks.events.length = 0;
    const failing = await loadDatabaseModule();
    await failing.getDatabase().catch(() => {});
    await settle();
    expect(mocks.events).not.toContain(LEGACY);
  });

  it('does not delete the PG17 database in the PWA path, which still moves it', async () => {
    await leave(PG17);
    const { getDatabase } = await loadDatabaseModule();

    await getDatabase();
    await settle();

    expect(mocks.events).not.toContain(LEGACY);
    expect(mocks.events).toContain('journal-dump');
  });

  it('keeps a plain database whose changes it cannot count, and opens the encrypted one', async () => {
    onDesktop();
    await leave(PG18, 'unreadable');
    const { getDatabase, isLeftoverSession } = await loadDatabaseModule();

    await getDatabase();
    await settle();

    expect((mocks.workerOptions.at(-1) as { key?: CryptoKey }).key).toBeInstanceOf(CryptoKey);
    expect(isLeftoverSession()).toBe(false);
    expect(mocks.events).not.toContain(PLAIN);
  });

  it('resets on request: deletes every local database, then makes a new key, and the next boot opens it', async () => {
    onDesktop();
    await leave(PG18);
    mocks.keyAnswer = 'missing';
    const { getDatabase } = await loadDatabaseModule();
    await expect(getDatabase()).rejects.toThrow('missing from the system keychain');

    items.set('journal-unsaved-edits:note-1', 'sealed:AAAA').set('journal-theme-preference', 'dark');
    const { resetLocalData } = await import('../lib/db/localReset');
    await resetLocalData();
    // The unload copies, sealed with the old key, go too; other settings stay (#1429).
    expect(localStorage.getItem('journal-unsaved-edits:note-1')).toBeNull();
    expect(localStorage.getItem('journal-theme-preference')).toBe('dark');

    const deletes = mocks.events.filter((event) => event.startsWith('delete:'));
    expect(deletes).toEqual([
      'delete:journal-data-19.a', 'delete:journal-data-19.b', 'delete:/pglite/journal-db-pg19',
      'delete:journal-data.a', 'delete:journal-data.b', PLAIN, LEGACY, 'delete:journal-db',
    ]);
    expect(mocks.events.indexOf(PLAIN)).toBeLessThan(mocks.events.indexOf('invoke:plugin:journal-db-key|reset_database_key'));
    // The query cache, sealed with the old key, goes too (#1429).
    expect(mocks.events).toContain('idb-delete:journal-query-cache');

    // The reload: an empty encrypted database with the new key, which the first sync fills.
    const reloaded = await loadDatabaseModule();
    await reloaded.getDatabase();
    expect((mocks.workerOptions.at(-1) as { key?: CryptoKey }).key).toBeInstanceOf(CryptoKey);
  });

  it('with a passphrase, also deletes the sealed sign-in, which a new passphrase could not open (#1429)', async () => {
    // The sign-in's keys come from the Homebase config, which reads the page's location.
    vi.stubGlobal('window', { __JOURNAL_NATIVE__: { platform: 'linux' }, __TAURI_INTERNALS__: {}, location: new URL('https://journal.test/') });
    mocks.keyAnswer = { passphrase: Array<number>(16).fill(3) };
    const { getDatabase } = await loadDatabaseModule();
    await expect(getDatabase()).rejects.toThrow('Enter the passphrase');

    items = new Map([['APSS', 'sealed:AAAA'], ['BX0900', 'sealed:BBBB'], ['identity', 'sam.dotyou.cloud']]);
    const { resetLocalData } = await import('../lib/db/localReset');
    await resetLocalData();
    expect([...items.keys()]).toEqual(['identity']);
  });

  it('closes the open database for good before the reset deletes it', async () => {
    onDesktop();
    await leave(PG18, 2);
    const { getDatabase } = await loadDatabaseModule();
    await getDatabase();

    const { resetLocalData } = await import('../lib/db/localReset');
    await resetLocalData();

    expect(mocks.events.indexOf('close')).toBeLessThan(mocks.events.indexOf(PLAIN));
    // A query after the reset waits for the reload instead of opening the database again.
    const later = await Promise.race([getDatabase().then(() => 'opened'), settle().then(() => 'waits')]);
    expect(later).toBe('waits');
  });
});

describe('Android: encryption off by default, an experimental opt-in (#1435)', () => {
  const onPlatform = (platform: string) => vi.stubGlobal('window', { __JOURNAL_NATIVE__: { platform }, __TAURI_INTERNALS__: {} });
  const invoked = () => mocks.events.filter((event) => event.startsWith('invoke:'));

  it('Android is plain by default and encrypted once opted in; iOS and the desktop always are', async () => {
    const { ANDROID_ENCRYPTION_DEFAULT, ANDROID_ENCRYPTION_KEY, usesEncryptedDatabase, inTauriApp } = await import('../lib/db/databaseKey');
    expect(ANDROID_ENCRYPTION_DEFAULT).toBe(false);
    for (const optedIn of [false, true]) {
      if (optedIn) items.set(ANDROID_ENCRYPTION_KEY, 'true');
      for (const [platform, encrypted] of [['android', optedIn], ['ios', true], ['macos', true], ['windows', true], ['linux', true]] as const) {
        onPlatform(platform);
        expect(usesEncryptedDatabase()).toBe(encrypted);
        // The sign-in stays in the keychain and locked notes keep working everywhere.
        expect(inTauriApp()).toBe(true);
      }
    }
    items.set(ANDROID_ENCRYPTION_KEY, 'false');
    onPlatform('android');
    expect(usesEncryptedDatabase()).toBe(false);
  });

  // The plain database is this build's, or one an older build left.
  it.each([
    [0, 'pg18'],
    [3, 'pg18'],
    [0, 'pg19'],
    [3, 'pg19'],
  ] as const)('opted in, with %s unsynced changes in the plain %s database: syncs those first, and deletes it once there are none', async (unsynced, engine) => {
    onPlatform('android');
    items.set('journal-android-encryption', 'true');
    await leave({ engine, encrypted: false }, unsynced);
    const { getDatabase, isLeftoverSession } = await loadDatabaseModule();

    await getDatabase();
    await new Promise((resolve) => setTimeout(resolve, 20));

    const last = mocks.workerOptions.at(-1) as { key?: CryptoKey; dataDir?: string };
    // Nothing is copied: the encrypted store starts empty and fills from Homebase.
    expect(mocks.events).not.toContain('journal-restore');
    if (unsynced === 0) {
      expect(last.key).toBeInstanceOf(CryptoKey);
      expect(deleted()).toEqual([`/pglite/journal-db-${engine}`]);
      expect(isLeftoverSession()).toBe(false);
    } else {
      expect(last.dataDir).toBe(DATA_DIRS[engine]);
      expect(deleted()).toEqual([]);
      expect(isLeftoverSession()).toBe(true);
    }
  });

  it('opens the plain database without asking for a key or loading pglite-cipher', async () => {
    onPlatform('android');
    const { getDatabase, isLeftoverSession } = await loadDatabaseModule();

    await getDatabase();

    expect(mocks.workerOptions).toHaveLength(1);
    expect(mocks.workerOptions[0].dataDir).toBe(DATA_DIRS.pg19);
    expect(invoked()).toEqual([]);
    expect(mocks.events).not.toContain('cipher-loaded');
    expect(isLeftoverSession()).toBe(false);
  });

  it('turns an app lock left on off quietly, without asking for the key', async () => {
    onPlatform('android');
    items.set('journal-app-lock', 'true');
    const { getDatabase } = await loadDatabaseModule();

    await getDatabase();

    expect(invoked()).toEqual(['invoke:plugin:journal-db-key|set_app_lock']);
    expect(items.get('journal-app-lock')).toBe('false');
    expect(mocks.workerOptions[0].dataDir).toBe(DATA_DIRS.pg19);
  });

  type Store = 'synced' | 'unsynced' | 'uncountable' | 'key missing' | 'corrupt';
  // The encrypted store an earlier build left → what the boot opens, and whether it deletes that store.
  const outcomes: Array<[Store, 'plain' | 'encrypted to sync it', boolean]> = [
    ['synced', 'plain', true],
    ['unsynced', 'encrypted to sync it', false],
    ['uncountable', 'plain', false],
    ['key missing', 'plain', true],
    ['corrupt', 'plain', true],
  ];

  const table = (['pg18', 'pg19'] as const).flatMap((engine) => outcomes.map((outcome) => [engine, ...outcome] as const));

  it.each(table)('%s store left %s: opens %s (deletes it: %s)', async (engine, store, opens, deletes) => {
    onPlatform('android');
    items = new Map([
      ['journal-app-lock', 'true'],
      ['journal-unsaved-edits:sealed-note', 'sealed:AAAA'],
      ['journal-unsaved-edits:plain-note', 'AAAA'],
    ]);
    const database = { engine, encrypted: true };
    await leave(database, store === 'uncountable' ? 'unreadable' : store === 'unsynced' ? 3 : 0);
    mocks.queryCache = new Uint8Array([1, 2, 3]);
    if (store === 'key missing') mocks.keyAnswer = 'missing';
    if (store === 'corrupt') mocks.openError[`${engine} encrypted`] = 'CorruptStoreError';
    const { getDatabase, isLeftoverSession } = await loadDatabaseModule();

    await getDatabase();

    // The lock goes before the key is read, so reading it asks nobody.
    expect(invoked().slice(0, 2)).toEqual(['invoke:plugin:journal-db-key|set_app_lock', 'invoke:plugin:journal-db-key|database_key']);
    const last = mocks.workerOptions.at(-1) as { key?: CryptoKey; dataDir?: string };
    if (opens === 'plain') {
      expect(last.dataDir).toBe(DATA_DIRS.pg19);
      expect(isLeftoverSession()).toBe(false);
    } else {
      expect(last.key).toBeInstanceOf(CryptoKey);
      expect(mocks.workerOptions).toHaveLength(1);
      expect(isLeftoverSession()).toBe(true);
    }
    // Nothing is copied: the plain database fills through the first sync.
    expect(mocks.events).not.toContain('journal-restore');
    expect(deleted()).toEqual(deletes ? indexedDbNames(database) : []);
    expect(mocks.events.includes('idb-delete:journal-query-cache')).toBe(deletes);
    expect(items.has('journal-unsaved-edits:sealed-note')).toBe(!deletes);
    expect(items.get('journal-unsaved-edits:plain-note')).toBe('AAAA');
    // The plain database opens only once the store is gone.
    if (deletes) expect(mocks.events.indexOf(`delete:${indexedDbNames(database)[1]}`)).toBeLessThan(mocks.events.indexOf('schema:pg19 plain'));
  });

  it('leaves a plain query cache alone when it deletes the store', async () => {
    onPlatform('android');
    await leave({ engine: 'pg18', encrypted: true });
    mocks.queryCache = '{"clientState":{}}';
    const { getDatabase } = await loadDatabaseModule();

    await getDatabase();

    expect(deleted()).toContain('journal-data.a');
    expect(mocks.events).not.toContain('idb-delete:journal-query-cache');
  });
});

describe('signing out (#1731)', () => {
  it('deletes every database but the open one, and never opens one that another tab holds again', async () => {
    await leave(PG17);
    await leave(PG18);
    items.set(VERSION_KEY, '0.5');
    const { getDatabase, deleteOtherDatabases } = await loadDatabaseModule();
    await getDatabase();
    let closeOtherTab = () => {};
    void locks.request('pglite-election-lock:journal-pglite-pg18', () => new Promise<void>((resolve) => (closeOtherTab = resolve)));

    await deleteOtherDatabases();
    expect(await present()).toEqual(['/pglite/journal-db-pg18', '/pglite/journal-db-pg19']);

    // The other tab still writes to it.
    mocks.unsynced['pg18 plain'] = 5;
    closeOtherTab();
    await launch();
    expect(mocks.workerOptions).toEqual([expect.objectContaining({ dataDir: DATA_DIRS.pg19 })]);
    expect(await present()).toEqual(['/pglite/journal-db-pg19']);
  });

  it("does not open the next identity's database while a tab still holds the last one's", async () => {
    // Signed out in a page that ran on the old database, with the new one open elsewhere.
    await leave(PG19);
    items.set(RETIRED_KEY, JSON.stringify({ '/pglite/journal-db-pg19': 'discarded' }));
    let closeOtherTab = () => {};
    void locks.request('pglite-election-lock:journal-pglite-pg19', () => new Promise<void>((resolve) => (closeOtherTab = resolve)));
    const { getDatabase, retryDatabase } = await loadDatabaseModule();
    await expect(getDatabase()).rejects.toThrow('Close the other tabs');
    expect(mocks.workerOptions).toEqual([]);

    closeOtherTab();
    await retryDatabase();
    expect(deleted()).toEqual(['/pglite/journal-db-pg19']);
  });
});

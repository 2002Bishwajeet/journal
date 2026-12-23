import { PGliteWorker } from '@electric-sql/pglite/worker';
import type { PGliteInterface } from '@electric-sql/pglite';
import { live } from '@electric-sql/pglite/live';
import type { PGliteWithLive } from '@electric-sql/pglite/live';
import { reportBootPhase, reportBootError, clearBootError, markBoot, startOpenProgress, reportOpenProgress, finishOpenProgress, reportDatabaseUpdate } from '../bootProgress';
import { nativePlatform } from '../native';
import { databaseExists, deleteDatabase, indexedDbNames, DATA_DIRS, LOCAL_DATABASES, type LocalDatabase } from './localDatabases';
import {
  deleteRetiredDatabase,
  findOldDatabase,
  getStoredPGliteVersion,
  isRetired,
  legacyMigrationSkipped,
  movesKeepStopping,
  noteMoveEnded,
  noteMoveStarted,
  preserveLegacyDatabase,
  retiredState,
  setRetiredState,
  setStoredPGliteVersion,
  skipLegacyMigration,
  workerId,
  DISCARDED,
  LegacyMigrationError,
  PGLITE_VERSION,
} from './pglite-migrate';
import type { CountJob, DumpJob } from './pglite-old-worker';
import type { RestoreJob } from './pglite-worker';
import type { OldDatabaseDump } from './oldEngines';
import { readRestored, type DumpOrigin } from './restoreDump';
import { countUnsyncedChanges } from './queries/unsyncedChanges';
import { initializeSchema, TRIGRAM_SEARCH_SQL } from './schema';
import { reloadPage } from '../reloadReason';
import { reportStorageError, trackCalls, watchDatabase } from './dbHealth';
import { encryptionOff, loadDatabaseKey, PassphraseNeededError, usesEncryptedDatabase, usesPassphrase } from './databaseKey';

// Web Lock that lets one tab move an old database. The 0.5 build takes the same one.
const MOVE_LOCK = 'journal-db-migrate';

let dbPromise: Promise<PGliteInterface> | null = null;
// In-flight retry, so concurrent Retry clicks share one attempt.
let retryPromise: Promise<PGliteInterface> | null = null;

// The database worker, stopped when Safari caches the page (see onPageHide).
let currentWorker: Worker | null = null;
// Rejects when the current worker's engine could not open its database. Queries wait for an
// open engine, so without this a damaged encrypted store (#1362) would hold the splash forever.
let workerOpenFailed: Promise<never> = new Promise(() => {});

// Set when this native app launch runs on the database an older build left (#1362, #1435).
let leftoverSession = false;

// The database this page has open.
let openedDatabase: LocalDatabase | null = null;
// Set when an old database was moved while this page opened: it then stays until a later launch.
let movedAtLaunch = false;
// Fails whatever waits for the current worker, when the page stops that worker.
let failWorker: (error: Error) => void = () => {};
let pageStopped = false;
const PAGE_STOPPED = 'The page was put in the background';

// Whether the current worker won the leader election, for a hang's diagnostic (#1467).
let leaderNow = false;
// Stops the heartbeat on the open database (#1467), before it is closed on purpose.
let stopWatching: (() => void) | null = null;

/**
 * Whether this native app launch runs on the plain database an older build left, because it
 * has changes that never synced (#1362): this launch's syncs send them, and the first
 * launch that finds it all synced deletes it and opens the encrypted database. On Android
 * with encryption off (#1435), the same for the encrypted store it left.
 */
export function isLeftoverSession(): boolean {
  return leftoverSession;
}

function stopWorker(worker: Worker) {
  pageStopped = true;
  worker.terminate();
  // Ends a boot, so that another page can take the lock of its move.
  failWorker(new Error(PAGE_STOPPED));
}

/**
 * Safari keeps a page it leaves in its back/forward cache with the database worker
 * suspended but still holding PGlite's leader election lock. The next page's worker then
 * never becomes the leader, and the app stays on the splash screen (#806). Stop the
 * worker when the page is cached, and reload the page if Safari shows it again.
 */
function onPageHide(event: PageTransitionEvent) {
  if (!event.persisted || !currentWorker) return;
  stopWorker(currentWorker);
  addEventListener('pageshow', () => reloadPage('pageshow-persisted'), { once: true });
}

/**
 * Android Chrome freezes a page that has been in the background for a while, and a
 * frozen worker keeps the election lock the same way, so the next launch of the app
 * hangs on the splash screen (#1006). Flush when the page is hidden, while it can still
 * run, and stop the worker when the page is frozen; reload the page when it resumes.
 */
function onVisibilityChange() {
  if (document.visibilityState === 'hidden') void flushToIndexedDb();
}

function onFreeze() {
  if (!currentWorker) return;
  stopWorker(currentWorker);
  document.addEventListener('resume', () => reloadPage('freeze-resume'), { once: true });
}

// Lazily enabled by the first search that needs a substring match — see ensureTrigramSearch().
let trigramSearchPromise: Promise<void> | null = null;

/**
 * Enable pg_trgm and its GIN indexes on demand. Deferred out of the boot path
 * because loading the extension costs ~1–2s per launch and only the substring and typo stages
 * of advancedSearch need it. Idempotent and run-once per app load; a failure
 * clears the cached promise so the next search retries.
 */
export function ensureTrigramSearch(db: PGliteInterface): Promise<void> {
  if (!trigramSearchPromise) {
    trigramSearchPromise = (async () => {
      await db.exec(TRIGRAM_SEARCH_SQL);
    })().catch((err) => {
      trigramSearchPromise = null;
      throw err;
    });
  }
  return trigramSearchPromise;
}

export function getDatabase(): Promise<PGliteInterface> {
  if (!dbPromise) {
    reportBootPhase('db-start');
    dbPromise = initDatabase()
      .then((db) => {
        reportBootPhase('db-ready');
        clearBootError();
        stopWatching = watchDatabase(db, { isLeader: () => leaderNow });
        return db;
      })
      .catch((err) => {
        // The rejection stays cached on purpose: every other caller (query
        // hooks, live subscriptions, tab and session hooks) would otherwise
        // start its own migration and re-import the ~10 MB legacy engine.
        // Only retryDatabase() begins a new attempt.
        reportBootError(err instanceof Error ? err : new Error(String(err)));
        throw err;
      });
  }
  return dbPromise;
}

/**
 * A fresh boot attempt — the boot error screen's Retry. Serialised, because two
 * concurrent attempts would interleave their boot-error reports, and the
 * previous attempt's worker is closed first: a boot that failed after the
 * worker started leaves it running, and a second worker on the same dataDir
 * would elect its own leader.
 */
export function retryDatabase(): Promise<PGliteInterface> {
  if (!retryPromise) {
    const previous = dbPromise;
    dbPromise = null;
    stopWatching?.();
    retryPromise = (async () => {
      if (previous) await previous.then((db) => db.close()).catch(() => {});
      return getDatabase();
    })().finally(() => {
      retryPromise = null;
    });
  }
  return retryPromise;
}

/**
 * Explicit opt-out offered after repeated migration failures: open the new
 * (empty) data dir and stop trying to migrate. Never call this automatically.
 *
 * The version is deliberately NOT stamped — that would be indistinguishable
 * from a finished migration and would let the cleanup delete the legacy data.
 * A separate skip flag keeps the old database, and the fact that it is still
 * unmigrated, visible to a later launch.
 */
export function bootWithoutLegacyData(): Promise<PGliteInterface> {
  // Both records must survive: without the keep, a later cleanup could delete
  // the data; without the skip, this launch fails the same way again. If either
  // write fails, change nothing rather than act on a choice we can't remember.
  if (!preserveLegacyDatabase() || !skipLegacyMigration()) {
    return Promise.reject(
      new Error("Couldn't save that choice — check your browser's storage settings, then try again"),
    );
  }
  console.warn('[DB] Opening without the legacy data at the user\'s request; the legacy database is kept');
  return retryDatabase();
}

/**
 * Closes the database for the rest of this page: every later getDatabase() waits for the
 * reload that follows. For the reset (#1362), which deletes the database under it.
 */
export async function shutDownDatabase(): Promise<void> {
  const previous = dbPromise;
  dbPromise = new Promise(() => {});
  stopWatching?.();
  await previous?.then((db) => db.close()).catch(() => {});
}

/**
 * Same singleton instance as getDatabase(), typed with the `live` extension
 * so callers can use PGlite live queries (db.live.incrementalQuery).
 */
export function getLiveDatabase(): Promise<PGliteWithLive> {
  return getDatabase() as Promise<PGliteWithLive>;
}

let flushCount = 0;

/**
 * Resolves once this tab's database worker has flushed what PGlite committed to IndexedDB.
 * PGlite's own syncToFs() only starts that flush under relaxedDurability (#833). For e2e's
 * syncToDisk; a follower tab's worker holds no data dir and answers at once.
 */
export function flushToIndexedDb(): Promise<void> {
  const worker = currentWorker;
  if (!worker) return Promise.resolve();
  const id = ++flushCount;
  return new Promise((resolve) => {
    const onMessage = (event: MessageEvent<{ type?: string; id?: number }>) => {
      if (event.data?.type !== 'journal-flushed' || event.data.id !== id) return;
      worker.removeEventListener('message', onMessage);
      resolve();
    };
    worker.addEventListener('message', onMessage);
    worker.postMessage({ type: 'journal-flush', id });
  });
}

// A worker whose script didn't load: offline, the retired engines aren't in the cache.
const ENGINE_NOT_LOADED = "The database engine couldn't be loaded";

/** What a worker needs to find a database. */
const sourceOf = ({ engine, encrypted }: LocalDatabase, key: CryptoKey | null) => ({
  // The native app's database is encrypted (#1361, #1364): its worker opens its own store with this key.
  ...(encrypted && key ? { key } : { dataDir: DATA_DIRS[engine] }),
  ...(engine === 'pg17' && { storedVersion: getStoredPGliteVersion() }),
});

/** Starts the worker of the live engine, or the one of the retired engines. The one before it must be stopped. */
function startWorker({ engine }: LocalDatabase): Worker {
  // It would hold the database's lock for as long as the page is frozen.
  if (pageStopped) throw new Error(PAGE_STOPPED);
  if (!currentWorker) {
    addEventListener('pagehide', onPageHide);
    document.addEventListener('visibilitychange', onVisibilityChange);
    document.addEventListener('freeze', onFreeze);
  }
  currentWorker = engine === 'pg19'
    ? new Worker(new URL('./pglite-worker.ts', import.meta.url), { type: 'module' })
    : new Worker(new URL('./pglite-old-worker.ts', import.meta.url), { type: 'module' });
  return currentWorker;
}

async function createWorkerInstance(database: LocalDatabase, key: CryptoKey | null): Promise<PGliteInterface> {
  const options: Record<string, unknown> = {
    ...sourceOf(database, key),
    // One per engine: PGliteWorker derives its leader election lock from it, so sharing one with an
    // old-build tab would run our queries against that tab's database. The PostgreSQL 18 one is the
    // 0.5 build's, as both are then on the same database.
    id: workerId(database),
    extensions: { live },
  };
  const worker = startWorker(database);
  leaderNow = false;
  // Android's encrypted open can take seconds on a large account: the splash shows how far it is (#1365).
  if (key && nativePlatform() === 'android') {
    startOpenProgress();
    worker.addEventListener('message', (event: MessageEvent<{ type?: string; done: number; total: number }>) => {
      if (event.data?.type === 'journal-open-progress') reportOpenProgress(event.data.done, event.data.total);
    });
  }
  // The worker's boot timing marks (#901): reading the data dir from IndexedDB, and Postgres up.
  // And this tab's worker won the leader election (#806). Listened for here, from the worker's
  // start: PGliteWorker only listens for `leader-now` once create() has taken its tab lock, so a
  // worker that wins the election first leaves db.isLeader false for good (#1446).
  worker.addEventListener('message', (event: MessageEvent<{ type?: string; step: string; at: number; text: string }>) => {
    if (event.data?.type === 'journal-boot-mark') markBoot(event.data.step, event.data.at - performance.timeOrigin);
    if (event.data?.type === 'leader-now') {
      leaderNow = true;
      markBoot('db-leader');
    }
    // The encrypted store can no longer write (workerFs.ts): a reload opens it again (#1467).
    if (event.data?.type === 'journal-storage-error') reportStorageError(event.data.text, true);
  });
  workerOpenFailed = new Promise<never>((_, reject) => {
    failWorker = reject;
    worker.addEventListener('message', (event: MessageEvent<{ type?: string; name: string; message: string }>) => {
      if (event.data?.type !== 'journal-open-error') return;
      reject(Object.assign(new Error(event.data.message), { name: event.data.name }));
    });
    // An error without a message is the script's load.
    worker.addEventListener('error', (event) => {
      if (!event.message) reject(new Error(ENGINE_NOT_LOADED));
    });
  });
  // Handled where a boot waits on it; a failure nobody waits for must not be unhandled.
  workerOpenFailed.catch(() => {});
  const created = PGliteWorker.create(worker, options).then((db) => {
    finishOpenProgress();
    // WASM fetched + compiled and the worker leader elected — the slowest
    // step of a cold boot, reported for the splash progress bar.
    reportBootPhase('db-worker');
    // Boot timing mark (#806): the leader accepted this tab. The leader accepts it before its
    // engine has loaded: db-idb-read, db-idb-loaded and db-open (from the worker) time that load (#901).
    void db.waitReady.then(() => markBoot('db-connected'));
    // Every call is recorded while it runs, for the heartbeat's diagnostic (#1467).
    return trackCalls(db);
  });
  return Promise.race([created, workerOpenFailed]).catch((err: unknown) => {
    worker.terminate();
    throw err;
  });
}

/** Sets up the schema of the database in `db`, which this page then runs on. */
async function setUpDatabase(database: LocalDatabase, db: PGliteInterface): Promise<PGliteInterface> {
  try {
    await Promise.race([initializeSchema(db), workerOpenFailed]);
  } catch (err) {
    // Don't leak the worker: a retry would add a second one.
    await db.close().catch(() => {});
    throw err;
  }
  openedDatabase = database;
  return db;
}

/** Opens a database with its engine and sets its schema up. The key opens an encrypted one. */
const openWorkerDatabase = async (database: LocalDatabase, key: CryptoKey | null) =>
  setUpDatabase(database, await createWorkerInstance(database, key));

// A job that shows no progress for this long has failed.
const JOB_IDLE_MS = 5 * 60_000;

/** Runs a job in a worker of `database`'s engine, and stops that worker, with the engine in it, when it is done. */
function runJob<Result>(
  database: LocalDatabase,
  job: DumpJob | CountJob | RestoreJob,
  transfer: Transferable[] = [],
  onProgress?: (percent: number) => void,
): Promise<Result> {
  const worker = startWorker(database);
  let idle: ReturnType<typeof setTimeout> | undefined;
  return new Promise<Result>((resolve, reject) => {
    failWorker = reject;
    const waitForNews = () => {
      clearTimeout(idle);
      idle = setTimeout(() => reject(new Error('The database worker stopped answering')), JOB_IDLE_MS);
    };
    waitForNews();
    worker.addEventListener('message', (event: MessageEvent<{ type?: string; result: Result; percent: number; name: string; message: string }>) => {
      const { type, result, percent, name, message } = event.data;
      if (type === 'journal-job-progress') {
        waitForNews();
        onProgress?.(percent);
      }
      if (type === 'journal-job-done') resolve(result);
      if (type === 'journal-job-error') reject(Object.assign(new Error(message), { name }));
    });
    worker.addEventListener('error', (event) => reject(new Error(event.message || ENGINE_NOT_LOADED)));
    worker.postMessage(job, transfer);
  }).finally(() => {
    clearTimeout(idle);
    worker.terminate();
  });
}

/**
 * The old database is in the new one, in the state `fingerprint` names. An empty one: it also has
 * tables that aren't, so it is kept.
 */
function noteMoved(old: LocalDatabase, fingerprint: string) {
  if (fingerprint) setRetiredState(old, fingerprint);
  else preserveLegacyDatabase();
}

/**
 * Moves an old database into `target`, a new one for the live engine, as SQL (#1731): Postgres can't
 * open the files of another major version. One engine at a time, each in its own worker, as a phone
 * has no memory for both. The dump only ever is in memory, and the old database stays as it is; a
 * later launch deletes it. When the move fails, this launch runs on the old database and its engine.
 */
async function moveDatabase(old: LocalDatabase, target: LocalDatabase, key: CryptoKey | null): Promise<PGliteInterface> {
  reportDatabaseUpdate(0);
  try {
    if (movesKeepStopping()) throw new Error('The last moves were cut short');
    noteMoveStarted();
    console.log(`[DB] Moving the ${old.engine} database to ${target.engine}...`);
    const dump = await runJob<OldDatabaseDump>(old, { type: 'journal-dump', ...sourceOf(old, key) });
    reportDatabaseUpdate(50);
    // An earlier attempt may have left one that opens and is empty.
    await deleteDatabase(target);
    const { sql, unsynced } = dump;
    const fingerprint = dump.leftBehind ? '' : dump.fingerprint;
    if (sql) {
      await runJob(target, { type: 'journal-restore', ...sourceOf(target, key), sql, fingerprint, unsynced }, [sql.buffer], (percent) =>
        reportDatabaseUpdate(50 + Math.floor(percent * 0.45)),
      );
    }
    const db = await openWorkerDatabase(target, key);
    noteMoved(old, fingerprint);
    noteMoveEnded();
    movedAtLaunch = true;
    console.log('[DB] The database is moved');
    return db;
  } catch (err) {
    // This page reloads when it is shown again.
    if (pageStopped) throw err;
    noteMoveEnded();
    // A wrong passphrase, which the page asks for again.
    if (err instanceof Error && err.name === 'WrongKeyError') throw err;
    console.error('[DB] Could not move the old database; opening it as it is:', err);
    await deleteDatabase(target).catch((reason: unknown) => console.warn('[DB] Could not delete the unfinished database:', reason));
    try {
      return await openWorkerDatabase(old, key);
    } catch (openError) {
      console.error('[DB] Could not open the old database either:', openError);
      throw old.engine === 'pg17' ? new LegacyMigrationError(err) : openError;
    }
  } finally {
    reportDatabaseUpdate(null);
  }
}

/**
 * Opens a database this device is done with, when it has changes that never synced, so that this
 * launch's syncs send them: ones a tab on an old build saved after the move, or ones in a database
 * of the other kind, plain or encrypted (#1362, #1435). `known` are the changes the new database got in
 * the move: sync may have stopped retrying one, and would bring every launch back here. Null: it has no
 * other changes and can be deleted.
 */
async function openLeftover(database: LocalDatabase, key: CryptoKey | null, known: string[] = []): Promise<PGliteInterface | null> {
  if (!(await databaseExists(indexedDbNames(database))) || (await isRetired(database))) return null;
  let db: PGliteInterface | null = null;
  let unsynced: number;
  if (database.engine === 'pg18') {
    const count = await runJob<{ unsynced: number; fingerprint: string }>(database, { type: 'journal-count-changes', ...sourceOf(database, key), known });
    unsynced = count.unsynced;
    if (unsynced === 0) setRetiredState(database, count.fingerprint);
  } else {
    db = await openWorkerDatabase(database, key);
    unsynced = await countUnsyncedChanges(db);
    if (unsynced === 0) setRetiredState(database, DISCARDED);
  }
  if (unsynced === 0) {
    await db?.close().catch(() => {});
    return null;
  }
  console.warn(`[DB] The database ${indexedDbNames(database)[0]} has ${unsynced} unsynced changes; opening it to sync them`);
  leftoverSession = database.encrypted !== usesEncryptedDatabase();
  return db ?? openWorkerDatabase(database, key);
}

/** Opens the live engine's database, if one is there with its tables in it, and tells what they were dumped from. */
async function openIfComplete(target: LocalDatabase, key: CryptoKey | null): Promise<{ db: PGliteInterface; origin: DumpOrigin | null } | null> {
  if (!(await databaseExists(indexedDbNames(target)))) return null;
  let db: PGliteInterface | undefined;
  try {
    db = await createWorkerInstance(target, key);
    const { complete, origin } = await Promise.race([readRestored(db), workerOpenFailed]);
    if (complete) return { db, origin };
  } catch (err) {
    // An encrypted one whose first write was cut short. Any other error says nothing of what is in it.
    if (!(err instanceof Error && err.name === 'IncompleteStoreError')) {
      await db?.close().catch(() => {});
      throw err;
    }
  }
  await db?.close().catch(() => {});
  return null;
}

/** Opens the live engine's database when an old one is there too, and moves the old one first if that was never finished. */
async function openBesideOld(old: LocalDatabase, target: LocalDatabase, key: CryptoKey | null): Promise<PGliteInterface> {
  if (retiredState(old) === DISCARDED) return openWorkerDatabase(target, key);
  const complete = await openIfComplete(target, key);
  if (!complete) return moveDatabase(old, target, key);
  const { db, origin } = complete;
  // The move was cut short after its last write, before it was noted here, or localStorage was full.
  if (retiredState(old) === null && origin) noteMoved(old, origin.fingerprint);
  if (old.engine === 'pg17' || (await isRetired(old, retiredState(old) ?? origin?.fingerprint))) return setUpDatabase(target, db);
  await db.close();
  const leftover = await openLeftover(old, key, origin?.unsynced).catch((err: unknown) => {
    // Its changes can't be counted, so it is kept. A later launch tries again.
    console.warn('[DB] Could not read the old database; keeping it:', err);
    return null;
  });
  return leftover ?? openWorkerDatabase(target, key);
}

/** The app's database, plain, or encrypted with a key. */
async function openDatabase(key: CryptoKey | null): Promise<PGliteInterface> {
  const target: LocalDatabase = { engine: 'pg19', encrypted: key !== null };
  // A sign-out couldn't delete it, and it has that identity's notes.
  if (retiredState(target) === DISCARDED) {
    await deleteRetiredDatabase(target);
    if (retiredState(target) !== null) throw new Error('Close the other tabs with your journal, then try again');
  }
  const old = await findOldDatabase(target.encrypted);
  if (!old) return openWorkerDatabase(target, key);
  // Two tabs would each move it, and one would clear what the other restored.
  const open = () => openBesideOld(old, target, key);
  const db = await navigator.locks.request(MOVE_LOCK, { ifAvailable: true }, (lock) => (lock ? open() : null));
  if (db) return db;
  // Another tab is moving it.
  movedAtLaunch = true;
  reportDatabaseUpdate(0);
  return navigator.locks.request(MOVE_LOCK, open).finally(() => reportDatabaseUpdate(null));
}

/**
 * The native app's database, desktop and phone (#1361, #1362, #1364). A plain database an older build
 * left is deleted once the encrypted one is open. If it has changes that never synced, this launch
 * runs on it instead, so the sync sends them first (isLeftoverSession). Its data is never
 * copied into the encrypted database, which starts empty and syncs from Homebase.
 */
async function openDesktopDatabase(): Promise<PGliteInterface> {
  for (const database of LOCAL_DATABASES.filter(({ engine, encrypted }) => !encrypted && engine !== 'pg17')) {
    const leftover = await openLeftover(database, null).catch((err: unknown) => {
      // Its changes can't be counted, so it is kept. A later launch tries again.
      console.warn('[DB] Could not read the plain database an older build left; keeping it:', err);
      return null;
    });
    if (leftover) return leftover;
  }
  return openDatabase(await loadDatabaseKey()).catch((err: unknown) => {
    // A wrong passphrase (#1363) asks again.
    if (usesPassphrase() && err instanceof Error && err.name === 'WrongKeyError') throw new PassphraseNeededError(false, true);
    throw err;
  });
}

// The encrypted store can't be opened, so it is deleted (#1435): its notes are on Homebase.
const UNOPENABLE = ['DatabaseKeyMissingError', 'CorruptStoreError', 'WrongKeyError'];

/**
 * Android with encryption off (#1435), #1362 in reverse: after opting out, or on a v2.73.14-17
 * install that never opted in. The app lock goes first, quietly: it gates the database key.
 * The encrypted store left behind is opened once with its key and its unsynced changes counted. With none, it is deleted with the sealed query cache
 * and the sealed unload copies of edits, and the plain database opens and fills through the
 * first sync. With some, this launch runs on it (isLeftoverSession), so the sync sends them.
 * A missing key or a store that won't open is deleted too; one whose changes can't be
 * counted is kept for a later launch. Nothing is copied. Null: open the plain database.
 */
async function leaveEncryptedStore(): Promise<PGliteInterface | null> {
  const encrypted = LOCAL_DATABASES.filter((database) => database.encrypted);
  const present = await databaseExists(encrypted.flatMap(indexedDbNames));
  const { appLockOn } = await import('../native/bridge');
  if (present || appLockOn()) {
    const { setAppLock } = await import('../appLock');
    await setAppLock(false).catch((err: unknown) => console.warn('[DB] Could not turn the app lock off:', err));
  }
  if (!present) return null;
  for (const database of encrypted) {
    if (!(await databaseExists(indexedDbNames(database)))) continue;
    try {
      const leftover = await openLeftover(database, await loadDatabaseKey(true));
      if (leftover) return leftover;
    } catch (err) {
      if (!(err instanceof Error && UNOPENABLE.includes(err.name))) {
        console.warn('[DB] Could not count the changes in the encrypted store left behind; keeping it:', err);
        return null;
      }
      console.warn('[DB] The encrypted store left behind can\'t be opened; deleting it:', err);
      setRetiredState(database, DISCARDED);
    }
  }
  try {
    for (const database of encrypted) await deleteRetiredDatabase(database);
    const { get, del } = await import('idb-keyval');
    const { QUERY_CACHE_KEY } = await import('../queryCache');
    if ((await get(QUERY_CACHE_KEY)) instanceof Uint8Array) await del(QUERY_CACHE_KEY);
    const { removeSealedCopies } = await import('../yjs/unsavedEdits');
    removeSealedCopies();
  } catch (err) {
    // A later launch tries again.
    console.warn('[DB] Could not delete the encrypted store left behind:', err);
  }
  return null;
}

const isOpened = ({ engine, encrypted }: LocalDatabase) => openedDatabase?.engine === engine && openedDatabase.encrypted === encrypted;

/** Deletes the databases earlier launches were done with, once this one runs on the live engine's. */
async function deleteRetiredDatabases(): Promise<void> {
  // Its notes are on Homebase, and the encrypted database never takes them from it, so it goes unread.
  const pg17: LocalDatabase = { engine: 'pg17', encrypted: false };
  if (usesEncryptedDatabase() && (await databaseExists(indexedDbNames(pg17)))) setRetiredState(pg17, DISCARDED);
  for (const database of LOCAL_DATABASES) {
    if (!isOpened(database)) await deleteRetiredDatabase(database);
  }
}

/** Sign-out: deletes the databases this page doesn't run on, so none brings this identity's notes back to the next. */
export async function deleteOtherDatabases(): Promise<void> {
  for (const database of LOCAL_DATABASES) {
    if (isOpened(database) || !(await databaseExists(indexedDbNames(database)))) continue;
    // What can't be deleted now is never opened again.
    setRetiredState(database, DISCARDED);
    await deleteRetiredDatabase(database);
  }
}

async function initDatabase(): Promise<PGliteInterface> {
  const encrypted = usesEncryptedDatabase();
  const leftover = encryptionOff() ? await leaveEncryptedStore() : null;
  if (leftover) return leftover;
  const db = encrypted ? await openDesktopDatabase() : await openDatabase(null);
  if (openedDatabase?.engine === 'pg19' && openedDatabase.encrypted === encrypted) {
    // Leave the stamp alone for a skipped migration: the legacy data is still
    // there, waiting, and must not look like it was migrated.
    if (!encrypted && !legacyMigrationSkipped()) setStoredPGliteVersion(PGLITE_VERSION);
    // Off the boot path, failures logged.
    if (!movedAtLaunch) deleteRetiredDatabases().catch((err) => console.warn('[DB] Could not delete an old database:', err));
  }
  return db;
}

export async function closeDatabase(): Promise<void> {
  stopWatching?.();
  if (dbPromise) {
    try {
      const db = await dbPromise;
      await db.close();
    } finally {
      dbPromise = null;
    }
  }
}

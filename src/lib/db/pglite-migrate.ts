import { readJson, readString, removeKey, writeJson } from '@/lib/storage';
import { databaseExists, databaseFingerprint, deleteDatabase, indexedDbNames, type LocalDatabase } from './localDatabases';

/** The live engine's version, stamped once a plain database of it is open. */
export const PGLITE_VERSION = '0.6';
const VERSION_KEY = 'journal-pglite-version';
// Present when the PostgreSQL 17 database must outlive the move: its template1 holds v0.3-era tables
// the move didn't copy, or the user chose to open without them.
const LEGACY_KEPT_KEY = 'journal-pglite-legacy-kept';
// Present when the user chose to open without their legacy data. Deliberately
// not the version stamp: the stamp would make this indistinguishable from a
// completed migration, and a later launch could never offer recovery.
const LEGACY_SKIP_KEY = 'journal-pglite-skip-legacy';
// The databases this device is done with, by the name of their first IndexedDB database.
const RETIRED_KEY = 'journal-pglite-retired';
// How many moves in a row ended without an answer: the tab was closed, or the system stopped it for its memory.
const CUT_SHORT_KEY = 'journal-pglite-moves-cut-short';

/**
 * Thrown when a PostgreSQL 17 database is present but could be neither moved nor opened. The caller
 * stamps nothing, so the next launch tries again instead of leaving the user's data behind a fresh
 * empty database.
 */
export class LegacyMigrationError extends Error {
  constructor(cause: unknown) {
    super('[PGlite Migration] legacy database present but could not be moved', { cause });
    this.name = 'LegacyMigrationError';
  }
}

function writeLocal(key: string, value: string): boolean {
  try {
    localStorage.setItem(key, value);
    return true;
  } catch (err) {
    console.warn(`[PGlite Migration] Could not persist ${key}:`, err);
    return false;
  }
}

export function getStoredPGliteVersion(): string | null {
  return readString(VERSION_KEY);
}

export function setStoredPGliteVersion(version: string): boolean {
  return writeLocal(VERSION_KEY, version);
}

/** Keeps the legacy database indefinitely. Returns false if that didn't persist. */
export function preserveLegacyDatabase(): boolean {
  return writeLocal(LEGACY_KEPT_KEY, 'kept');
}

export function legacyMigrationSkipped(): boolean {
  return readString(LEGACY_SKIP_KEY) !== null;
}

/** Records the user's choice to open without the legacy data. */
export function skipLegacyMigration(): boolean {
  return writeLocal(LEGACY_SKIP_KEY, 'skipped');
}

/** Whether the last two moves were cut short, so this launch must open without one. The launch after it tries again. */
export function movesKeepStopping(): boolean {
  return Number(readString(CUT_SHORT_KEY)) >= 2;
}

/** A move starts: it counts as cut short until noteMoveEnded. */
export function noteMoveStarted(): void {
  writeLocal(CUT_SHORT_KEY, String(Number(readString(CUT_SHORT_KEY)) + 1));
}

export function noteMoveEnded(): void {
  removeKey(CUT_SHORT_KEY);
}

/** Instead of a fingerprint: whatever is written to the database now, it goes. */
export const DISCARDED = 'discarded';

/**
 * The state (databaseFingerprint) in which this device was done with a database: moved to the new
 * engine, or without unsynced changes. Null while it isn't.
 */
export function retiredState(database: LocalDatabase): string | null {
  return readJson<Record<string, string>>(RETIRED_KEY)?.[indexedDbNames(database)[0]] ?? null;
}

export function setRetiredState(database: LocalDatabase, state: string | null): void {
  if (state === retiredState(database)) return;
  const states = readJson<Record<string, string>>(RETIRED_KEY) ?? {};
  const [name] = indexedDbNames(database);
  if (state === null) delete states[name];
  else states[name] = state;
  writeJson(RETIRED_KEY, states);
}

/** Whether nothing was written to a database since this device was done with it. */
export async function isRetired(database: LocalDatabase, state = retiredState(database)): Promise<boolean> {
  return state === DISCARDED || (state !== null && state === (await databaseFingerprint(database)));
}

/**
 * The id of the PGliteWorker on a database, which names the lock its leader tab holds. A page can't
 * delete a database that shares the id of the one it runs on. The two PostgreSQL 18 ones do share it, as
 * in the 0.5 build, whose tabs this lock must keep out.
 */
export const workerId = ({ engine, encrypted }: LocalDatabase) =>
  `journal-pglite-${engine}${encrypted && engine === 'pg19' ? '-encrypted' : ''}`;

// A worker that was just stopped still holds its lock for a moment.
const LOCK_WAIT_MS = 2000;

/**
 * Deletes a retired database. Not while a tab, of this build or an old one, has it open, and not if
 * one wrote to it since: a later launch looks at it again.
 */
export async function deleteRetiredDatabase(database: LocalDatabase): Promise<void> {
  if (retiredState(database) === null) return;
  if (!(await databaseExists(indexedDbNames(database)))) return setRetiredState(database, null);
  try {
    await navigator.locks.request(`pglite-election-lock:${workerId(database)}`, { signal: AbortSignal.timeout(LOCK_WAIT_MS) }, async () => {
      if (!(await isRetired(database))) return;
      // An encrypted one is two IndexedDB databases: a stop between them must not leave half of it to be opened.
      setRetiredState(database, DISCARDED);
      await deleteDatabase(database);
      setRetiredState(database, null);
      console.log(`[DB] Deleted the old database ${indexedDbNames(database)[0]}`);
    });
  } catch (err) {
    console.warn(`[DB] Keeping the old database ${indexedDbNames(database)[0]} for now:`, err);
  }
}

/**
 * The database an older build left for this launch to move, or null: the PostgreSQL 18 one, or the
 * PostgreSQL 17 one while the 0.5 build never finished with it.
 */
export async function findOldDatabase(encrypted: boolean): Promise<LocalDatabase | null> {
  const pg18: LocalDatabase = { engine: 'pg18', encrypted };
  const pg17: LocalDatabase = { engine: 'pg17', encrypted: false };
  const stampedDone = ['0.5', PGLITE_VERSION].includes(getStoredPGliteVersion() ?? '');
  const pg17Done = encrypted || stampedDone || legacyMigrationSkipped() || readString(LEGACY_KEPT_KEY) !== null;
  if (!pg17Done && (await databaseExists(indexedDbNames(pg17)))) return pg17;
  return (await databaseExists(indexedDbNames(pg18))) ? pg18 : null;
}

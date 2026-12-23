/**
 * The databases Journal has made on this device, and what can be done to them without an engine.
 * Postgres refuses a data dir of another major version, so each major has databases of its own.
 */

/** PGlite 0.6 (PostgreSQL 19), the engine the app runs on, 0.5 (18), and 0.3 and 0.4 (17). */
export type Engine = 'pg19' | 'pg18' | 'pg17';

export interface LocalDatabase {
  engine: Engine;
  encrypted: boolean;
}

export const DATA_DIRS: Record<Engine, string> = {
  pg19: 'idb://journal-db-pg19',
  pg18: 'idb://journal-db-pg18',
  pg17: 'idb://journal-db',
};

/**
 * The encrypted databases' IndexedDB stores (#1361): the databases `<name>.a` and `<name>.b`, the
 * pair a data key rotation needs. The names say nothing about what they hold.
 */
export const ENCRYPTED_STORE = 'journal-data-19';
export const PG18_ENCRYPTED_STORE = 'journal-data';

export const LOCAL_DATABASES: LocalDatabase[] = [
  { engine: 'pg19', encrypted: true },
  { engine: 'pg19', encrypted: false },
  { engine: 'pg18', encrypted: true },
  { engine: 'pg18', encrypted: false },
  { engine: 'pg17', encrypted: false },
];

/** The IndexedDB databases a local database is in. */
export function indexedDbNames({ engine, encrypted }: LocalDatabase): string[] {
  if (encrypted) {
    const store = engine === 'pg19' ? ENCRYPTED_STORE : PG18_ENCRYPTED_STORE;
    return [`${store}.a`, `${store}.b`];
  }
  const name = DATA_DIRS[engine].replace('idb://', '');
  // PGlite 0.3 once left its database without the prefix.
  return engine === 'pg17' ? [`/pglite/${name}`, name] : [`/pglite/${name}`];
}

/**
 * Whether any of these IndexedDB databases exists, without loading an engine. Prefers
 * indexedDB.databases(); falls back (older Safari, which lacks it) to opening each name.
 */
export async function databaseExists(names: string[]): Promise<boolean> {
  if (typeof indexedDB === 'undefined') return false;
  if (typeof indexedDB.databases === 'function') {
    const existing = (await indexedDB.databases()).map((d) => d.name);
    return names.some((name) => existing.includes(name));
  }
  for (const name of names) {
    const db = await openExisting(name);
    db?.close();
    if (db) return true;
  }
  return false;
}

/** Opens an IndexedDB database, or null when there is none: it is never created. */
function openExisting(name: string): Promise<IDBDatabase | null> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(name);
    let created = false;
    request.onupgradeneeded = () => {
      created = true;
      request.transaction?.abort();
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => (created ? resolve(null) : reject(request.error));
  });
}

/**
 * A digest that changes with every write to a local database, read without its engine: the time each
 * file of a plain one was written, or the root record of an encrypted one, which each commit replaces.
 */
export async function databaseFingerprint(database: LocalDatabase): Promise<string> {
  const parts: string[] = [];
  for (const name of indexedDbNames(database)) {
    const db = await openExisting(name);
    if (!db) continue;
    try {
      parts.push(name);
      await new Promise<void>((resolve, reject) => {
        // Emscripten's IDBFS keeps files in FILE_DATA, pglite-cipher its records in kv, the root at key 2.
        const table = database.encrypted ? 'kv' : 'FILE_DATA';
        if (!db.objectStoreNames.contains(table)) return resolve();
        const tx = db.transaction(table, 'readonly');
        const store = tx.objectStore(table);
        if (database.encrypted) {
          const root = store.get(2) as IDBRequest<Uint8Array | undefined>;
          root.onsuccess = () => parts.push(String(root.result));
        } else {
          const files = store.index('timestamp').openKeyCursor();
          files.onsuccess = () => {
            if (!files.result) return;
            parts.push(`${String(files.result.primaryKey)} ${Number(files.result.key)}`);
            files.result.continue();
          };
        }
        tx.oncomplete = () => resolve();
        tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  }
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(parts.join('\n')));
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, '0')).join('');
}

const BLOCKED_GRACE_MS = 2000;

/** Deletes a local database's IndexedDB databases, and rejects while a page still has one open. */
export async function deleteDatabase(database: LocalDatabase): Promise<void> {
  for (const name of indexedDbNames(database)) {
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.deleteDatabase(name);
      let grace: ReturnType<typeof setTimeout> | undefined;
      request.onsuccess = () => {
        clearTimeout(grace);
        resolve();
      };
      request.onerror = () => {
        clearTimeout(grace);
        reject(request.error);
      };
      // WebKit reports a delete as blocked while the connection a closed worker had is still closing.
      request.onblocked = () => {
        grace = setTimeout(() => reject(new Error('The local database is still open in another tab')), BLOCKED_GRACE_MS);
      };
    });
  }
}

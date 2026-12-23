/**
 * The move of a device's old database to the live engine (#1731), as the app boots: the real pglite.ts,
 * both real workers and every real engine, on an IndexedDB in memory (databaseTabs.ts). The old
 * databases are written by the engines that wrote them (oldDatabases.ts).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PGlite, type PGliteInterface } from '@electric-sql/pglite';
import { EncryptedFs, importKek, IndexedDbBackend } from 'pglite-cipher';
import { databaseFingerprint } from '@/lib/db/localDatabases';
import { closeTabs, enginesOverlapped, hooks, inNativeApp, locks, openTab, pageEvent, resetDevice, storage, workerLog } from './databaseTabs';
import { allRows, editPg18, HARD_TEXT, NOTE, openPg18, SECRET, SEED_SQL, seedPg17, seedPg18, SYNCED_SQL } from './oldDatabases';

const PLAIN_18 = '/pglite/journal-db-pg18';
const PLAIN_19 = '/pglite/journal-db-pg19';
const ENCRYPTED_19 = ['journal-data-19.a', 'journal-data-19.b'];
const PG18 = { engine: 'pg18', encrypted: false } as const;
const KEY_BYTES = Array<number>(32).fill(7);
const newKey = () => importKek(Uint8Array.from(KEY_BYTES));

const native = vi.hoisted(() => ({ answer: null as unknown, asked: 0 }));
vi.mock('@tauri-apps/api/core', () => ({
  invoke: async (command: string) => {
    if (command.endsWith('|database_key')) native.asked++;
    return native.answer;
  },
}));
// Its heartbeat would go on after the page is closed.
vi.mock('@/lib/db/dbHealth', () => ({ reportStorageError: () => {}, trackCalls: (db: unknown) => db, watchDatabase: () => () => {} }));
vi.mock('idb-keyval', () => ({ get: async () => undefined, set: async () => {}, del: async () => {} }));

function onDesktop(platform = 'macos') {
  inNativeApp(platform);
  native.answer = { key: KEY_BYTES };
}

/** An Android device with a synced plain database of the live engine, whose user then turns encryption on. */
async function optInOnAndroid() {
  onDesktop('android');
  await launch((db) => db.exec(SYNCED_SQL));
  expect(await databases()).toEqual([PLAIN_19]);
  storage.set('journal-android-encryption', 'true');
}

const databases = async () => (await indexedDB.databases()).map(({ name }) => name).sort();
const majorOf = async (pg: PGliteInterface) => (await pg.query<{ v: string }>(`SELECT current_setting('server_version') AS v`)).rows[0].v.split('.')[0];
const started = (entry: string) => workerLog.filter((line) => line === entry).length;
/** Rows without the stamp the move adds. */
const movedRows = async (pg: PGliteInterface) => {
  const { restored_database: _stamp, ...rows } = await allRows(pg);
  return rows;
};
async function rowsOfPg18(key?: CryptoKey) {
  const { pg } = await openPg18(key);
  const rows = await allRows(pg);
  await pg.close();
  return rows;
}
/** One launch of the app, from the page load until it is closed. */
async function launch<T>(during: (db: PGliteInterface, tab: Awaited<ReturnType<typeof openTab>>) => Promise<T>): Promise<T> {
  const tab = await openTab();
  try {
    const db = await tab.getDatabase();
    const result = await during(db, tab);
    await tab.flushToIndexedDb();
    return result;
  } finally {
    closeTabs();
  }
}
/** The delete runs after the boot, which doesn't wait for it. */
const waitUntilDeleted = (name: string) => vi.waitFor(async () => expect(await databases()).not.toContain(name), { timeout: 5000 });

beforeEach(() => {
  resetDevice();
  native.answer = null;
  native.asked = 0;
  for (const method of ['log', 'warn', 'error'] as const) vi.spyOn(console, method).mockImplementation(() => {});
});

afterEach(() => {
  closeTabs();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe('moving a PostgreSQL 18 database', () => {
  it.each([
    ['plain, in a browser', false],
    ['encrypted, in the native app', true],
  ])('opens with the same rows in every table: %s', async (_, encrypted) => {
    const key = encrypted ? await newKey() : undefined;
    if (encrypted) onDesktop();
    await seedPg18(key);
    const before = await rowsOfPg18(key);
    // The test means nothing for a table without rows.
    expect(Object.entries(before).filter(([, rows]) => rows.length === 0)).toEqual([]);

    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      expect(await movedRows(db)).toEqual(before);
      const note = await db.query<{ text: string }>('SELECT plain_text_content AS text FROM search_index WHERE doc_id = $1', [NOTE]);
      expect(note.rows[0].text).toBe(HARD_TEXT);
      // The next row's id follows the moved ones, and search finds the note.
      await db.query(`INSERT INTO document_updates (doc_id, update_blob) VALUES ($1, '\\x01')`, [NOTE]);
      const found = await db.query(`SELECT 1 FROM search_index WHERE search_vector @@ websearch_to_tsquery('journal', 'cafe') AND journal_unaccent(title) ILIKE '%bob%'`);
      expect(found.rows).toHaveLength(1);
      // Triggers of the old database's live queries stay behind.
      expect((await db.query(`SELECT 1 FROM pg_proc WHERE proname LIKE '\\_notify\\_%'`)).rows).toEqual([]);
    });
    // The launch after it finds the moved database, with what was added.
    await launch(async (db) => {
      const rows = await movedRows(db);
      expect(rows.document_updates).toHaveLength(before.document_updates.length + 1);
      expect(rows.search_index).toEqual(before.search_index);
    });
    expect(started('journal-dump old engine')).toBe(1);
  }, 120_000);

  it('moves a database whose tables an older build made, at the first launch', async () => {
    await seedPg18(undefined, `${SEED_SQL} ${SYNCED_SQL} ALTER TABLE folders DROP COLUMN locked; UPDATE schema_meta SET version = '1';`);

    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      expect((await db.query(`SELECT doc_id, locked FROM search_index, folders WHERE name LIKE 'Travel%'`)).rows).toEqual([{ doc_id: NOTE, locked: false }]);
    });
  }, 120_000);

  it('the old and the new engine are never in memory together', async () => {
    await seedPg18();
    await launch(async () => {
      expect(workerLog).toEqual([
        'start old engine', 'journal-dump old engine', 'stop old engine',
        'start live engine', 'journal-restore live engine', 'stop live engine',
        'start live engine',
      ]);
    });
    // Nor when the old build saved a change since, and the launch looks at both.
    await editPg18(`UPDATE search_index SET title = 'edited'`);
    await launch(async (db) => expect(await majorOf(db)).toBe('18'));
    expect(enginesOverlapped()).toBe(false);
  }, 120_000);
});

describe('moving a PostgreSQL 17 database', () => {
  it.each(['0.4', '0.3'] as const)('moves a PostgreSQL 17 database of PGlite %s straight to 19', async (version) => {
    await seedPg17(version);
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      expect((await db.query('SELECT title FROM search_index')).rows).toEqual([{ title: 'from 17' }]);
    });
    expect(storage.get('journal-pglite-version')).toBe('0.6');
    expect(await databases()).not.toContain(PLAIN_18);
    // The old database goes on the launch after.
    await launch(async () => waitUntilDeleted('/pglite/journal-db'));
  }, 120_000);
});

/** The next launch moves the database whole, whatever the one before it left. */
async function expectMoved(before: Record<string, string[]>) {
  hooks.start = () => {};
  hooks.job = () => true;
  await launch(async (db) => {
    expect(await majorOf(db)).toBe('19');
    expect(await movedRows(db)).toEqual(before);
  });
}

describe('a move that is stopped', () => {
  /** Closes the app at a point of the move that `at` waits for, and resolves once it is closed. */
  const closeAt = (at: (close: () => void) => void) => new Promise<void>((resolve) => at(() => {
    closeTabs();
    resolve();
  }));

  it.each([
    ['after the dump', 2, (close: () => void) => {
      hooks.job = (type) => {
        if (type !== 'journal-restore') return true;
        close();
        return false;
      };
    }],
    ['during the restore', 2, (close: () => void) => {
      hooks.job = (type, worker) => {
        worker.addEventListener('message', (event) => {
          if (type === 'journal-restore' && (event as MessageEvent<{ type: string }>).data.type === 'journal-job-progress') close();
        });
        return true;
      };
    }],
    // Its tables are all there, so it isn't restored again.
    ['after the restore, before the stamp', 1, (close: () => void) => {
      hooks.start = () => {
        if (workerLog.includes('stop live engine')) close();
      };
    }],
  ])('stopped %s: the old database is as it was, and the next launch has every row', async (_, dumps, at) => {
    await seedPg18();
    const before = await rowsOfPg18();
    const state = await databaseFingerprint(PG18);

    const closed = closeAt(at);
    void (await openTab()).getDatabase();
    await closed;

    expect(storage.get('journal-pglite-version')).toBeUndefined();
    expect(await databaseFingerprint(PG18)).toBe(state);
    await expectMoved(before);
    expect(started('journal-dump old engine')).toBe(dumps);
  }, 120_000);

  it('stopped before the move was noted, or with a full localStorage: the next launch knows it from the new database', async () => {
    await seedPg18();
    const { setItem } = localStorage;
    localStorage.setItem = () => {
      throw new Error('QuotaExceededError');
    };
    await launch(async (db) => {
      await db.exec(`UPDATE search_index SET title = 'edited after the move'`);
    });
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      expect((await db.query('SELECT title FROM search_index')).rows).toEqual([{ title: 'edited after the move' }]);
      // Never deleted without the note.
      expect(await databases()).toEqual([PLAIN_18, PLAIN_19]);
    });
    localStorage.setItem = setItem;
  }, 120_000);

  it.each([
    ['plain', false],
    ['encrypted', true],
  ])('stopped where a new %s database that opens and is empty is left: it is cleared, and has every row', async (_, encrypted) => {
    const key = encrypted ? await newKey() : undefined;
    if (encrypted) onDesktop();
    await seedPg18(key);
    const before = await rowsOfPg18(key);
    const fs = key && new EncryptedFs({ backend: IndexedDbBackend.pair('journal-data-19'), key, mode: 'create' });
    await (await PGlite.create({ ...(fs ? { fs } : { dataDir: 'idb://journal-db-pg19' }) })).close();

    await expectMoved(before);
    expect(started('journal-restore live engine')).toBe(1);
  }, 120_000);

  it.each([
    ['is restored', 'journal-restore live engine'],
    ['opens', 'stop live engine'],
  ])('stopped as its page goes to the background while the new database %s: no lock is left for the next page to wait for', async (_, after) => {
    await seedPg18();
    const hide = () => {
      if (workerLog.includes(after)) setTimeout(() => pageEvent('pagehide', { persisted: true }));
    };
    hooks.start = hide;
    hooks.job = () => {
      hide();
      return true;
    };
    const tab = await openTab();
    await expect(tab.getDatabase()).rejects.toThrow('background');
    // Safari keeps the page, whose locks would stay too.
    await vi.waitFor(async () => expect((await locks.query()).held).toEqual([]));
    expect(workerLog.at(-1)).toMatch(/^stop/);
  }, 120_000);
});

describe('when the move fails', () => {
  /** The device has no room for the new database. */
  const fillDisk = () => {
    const { put } = IDBObjectStore.prototype;
    const full = vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      if (this.transaction.db.name === PLAIN_19) throw new DOMException('The disk is full', 'QuotaExceededError');
      return put.apply(this, args);
    });
    return () => full.mockRestore();
  };

  it('when the move fails, opens the old database with its engine, and tries again at the next launch', async () => {
    await seedPg18();
    const before = await rowsOfPg18();
    const freeDisk = fillDisk();

    await launch(async (db, tab) => {
      expect(await majorOf(db)).toBe('18');
      expect(await allRows(db)).toEqual(before);
      // An ordinary launch: the sync sends its changes, and a new one is saved.
      expect(tab.isLeftoverSession()).toBe(false);
      await db.query(`UPDATE search_index SET title = 'written meanwhile'`);
    });
    expect(await databases()).toEqual([PLAIN_18]);
    expect(storage.get('journal-pglite-version')).toBeUndefined();
    expect(enginesOverlapped()).toBe(false);

    freeDisk();
    const after = await rowsOfPg18();
    expect(after.search_index[0]).toContain('written meanwhile');
    await expectMoved(after);
  }, 120_000);

  it('when the move fails for a PostgreSQL 17 database, opens it with the 0.4 engine', async () => {
    await seedPg17('0.4');
    const freeDisk = fillDisk();
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('17');
      expect((await db.query('SELECT title FROM search_index')).rows).toEqual([{ title: 'from 17' }]);
    });
    freeDisk();
    await launch(async (db) => expect(await majorOf(db)).toBe('19'));
  }, 120_000);

  it('when the move fails and the old engine cannot open the database either, never opens an empty one', async () => {
    await seedPg18();
    // Offline, neither script of the old engine loads.
    hooks.start = (worker) => {
      if (worker.engine === 'old engine') setTimeout(() => worker.fail());
    };
    const tab = await openTab();
    await expect(tab.getDatabase()).rejects.toThrow("couldn't be loaded");
    closeTabs();
    expect(workerLog).not.toContain('start live engine');
    expect(await databases()).toEqual([PLAIN_18]);
  }, 120_000);

  it('when the move fails by ending the app twice, as a phone out of memory does, the next launch opens the old database', async () => {
    await seedPg18();
    for (let i = 0; i < 2; i++) {
      const closed = new Promise<void>((resolve) => {
        hooks.job = () => {
          closeTabs();
          resolve();
          return false;
        };
      });
      void (await openTab()).getDatabase();
      await closed;
    }
    hooks.job = () => true;
    await launch(async (db) => expect(await majorOf(db)).toBe('18'));
    await launch(async (db) => expect(await majorOf(db)).toBe('19'));
  }, 120_000);
});

describe('deleting the old database', () => {
  it('keeps the old database until a later launch, once the new one has opened', async () => {
    await seedPg18();
    await launch(async () => {
      await new Promise((resolve) => setTimeout(resolve, 100));
      expect(await databases()).toEqual([PLAIN_18, PLAIN_19]);
    });
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      await waitUntilDeleted(PLAIN_18);
    });
    expect(started('start old engine')).toBe(1);
  }, 120_000);

  it('deleting the old database waits for the changes the old build wrote to it since the dump', async () => {
    await seedPg18();
    await launch(async () => {});
    await editPg18(`UPDATE search_index SET title = 'edited after the move'`);

    // It has changes that never synced, so this launch runs on it and its syncs send them.
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('18');
      expect((await db.query('SELECT title FROM search_index')).rows).toEqual([{ title: 'edited after the move' }]);
      await db.exec(SYNCED_SQL);
    });
    expect(await databases()).toEqual([PLAIN_18, PLAIN_19]);

    // Synced now: the sync brings them to the new database, and the old one can go.
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      await waitUntilDeleted(PLAIN_18);
    });
    expect(enginesOverlapped()).toBe(false);
  }, 120_000);

  it('deleting the old database does not wait for a change the new one already has, which sync stopped retrying', async () => {
    const written = '33333333-3333-4333-8333-333333333333';
    await seedPg18(undefined, `${SEED_SQL} ${SYNCED_SQL}
      UPDATE sync_records SET sync_status = 'pending' WHERE local_id = '${NOTE}';
      UPDATE sync_errors SET permanent = TRUE;`);
    await launch(async () => {});
    await editPg18(`
      INSERT INTO search_index (doc_id, title) VALUES ('${written}', 'written after the move');
      INSERT INTO sync_records (local_id, entity_type, sync_status) VALUES ('${written}', 'note', 'pending');`);

    // The syncs of this launch send the note the old build wrote, and refuse the other one again.
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('18');
      await db.exec(`UPDATE sync_records SET sync_status = 'synced' WHERE local_id = '${written}'; UPDATE sync_errors SET retry_count = 9;`);
    });

    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      const kept = await db.query('SELECT sync_status, dirty_generation FROM sync_records WHERE local_id = $1', [NOTE]);
      expect(kept.rows).toEqual([{ sync_status: 'pending', dirty_generation: 3 }]);
      await waitUntilDeleted(PLAIN_18);
    });
  }, 120_000);

  it('deleting the old database, the encrypted pair, that is stopped halfway never opens the half left', async () => {
    onDesktop();
    const key = await newKey();
    await seedPg18(key);
    await launch(async () => {});
    const { setRetiredState, DISCARDED } = await import('@/lib/db/pglite-migrate');
    setRetiredState({ engine: 'pg18', encrypted: true }, DISCARDED);
    await new Promise((resolve) => (indexedDB.deleteDatabase('journal-data.a').onsuccess = resolve));

    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      await waitUntilDeleted('journal-data.b');
    });
    expect(started('start old engine')).toBe(1);
    expect(storage.get('journal-pglite-retired')).toBe('{}');
  }, 120_000);
});

describe('turning encryption on, on Android', () => {
  it('deletes the plain database once the encrypted one is open', async () => {
    await optInOnAndroid();
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      await waitUntilDeleted(PLAIN_19);
    });
    expect(await databases()).toEqual(ENCRYPTED_19);
  }, 120_000);

  it('a sign-out deletes a plain database that was kept, as its changes could not be counted', async () => {
    await optInOnAndroid();
    let starts = 0;
    hooks.start = (worker) => {
      if (++starts === 1) setTimeout(() => worker.fail());
    };
    await launch(async (_, tab) => {
      expect(await databases()).toEqual([PLAIN_19, ...ENCRYPTED_19]);
      await tab.deleteOtherDatabases();
      expect(await databases()).toEqual(ENCRYPTED_19);
    });
  }, 120_000);
});

describe('reset and sign-out', () => {
  it('reset and sign-out: a sign-out deletes the old database too, and one another tab holds is never opened again', async () => {
    await seedPg18();
    await launch(async (_, tab) => {
      await tab.deleteOtherDatabases();
      expect(await databases()).toEqual([PLAIN_19]);
    });

    // An old build's tab has the database open: it can't go now.
    resetDevice();
    await seedPg18();
    let closeOldTab = () => {};
    void locks.request('pglite-election-lock:journal-pglite-pg18', () => new Promise<void>((resolve) => (closeOldTab = resolve)));
    await launch(async (_, tab) => {
      await tab.deleteOtherDatabases();
      expect(await databases()).toEqual([PLAIN_18, PLAIN_19]);
    });
    await editPg18(`UPDATE search_index SET title = 'of the identity that signed out'`);
    closeOldTab();
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      await waitUntilDeleted(PLAIN_18);
    });
  }, 120_000);

  it('reset and sign-out: a reset deletes the old and the new database', async () => {
    onDesktop();
    await seedPg18(await newKey());
    const tab = await openTab();
    await tab.getDatabase();
    expect(await databases()).toEqual(['journal-data-19.a', 'journal-data-19.b', 'journal-data.a', 'journal-data.b']);
    await tab.run(async () => (await import('@/lib/db/localReset')).resetLocalData());
    expect(await databases()).toEqual([]);
    expect(storage.get('journal-pglite-retired')).toBe('{}');
  }, 120_000);
});

describe('other tabs', () => {
  type Files = [IDBValidKey, unknown][];
  const pg18Files = (mode: IDBTransactionMode) => new Promise<IDBObjectStore>((resolve) => {
    const request = indexedDB.open(PLAIN_18);
    request.onsuccess = () => resolve(request.result.transaction('FILE_DATA', mode).objectStore('FILE_DATA'));
  });
  async function filesOfPg18(): Promise<Files> {
    const store = await pg18Files('readonly');
    const [keys, files] = await Promise.all([store.getAllKeys(), store.getAll()].map((request) =>
      new Promise<unknown[]>((resolve) => (request.onsuccess = () => resolve(request.result)))));
    return keys.map((key, i) => [key as IDBValidKey, files[i]]);
  }
  /** Saves these files in one transaction, as the old build does. */
  async function writeFilesOfPg18(files: Files) {
    const store = await pg18Files('readwrite');
    store.clear();
    for (const [key, file] of files) store.put(file, key);
    await new Promise((resolve) => (store.transaction.oncomplete = resolve));
  }

  it('other tabs of this build wait for the one that moves the data, and share its database', async () => {
    await seedPg18();
    const before = await rowsOfPg18();
    const tabs = [await openTab(), await openTab()];
    const [first, second] = await Promise.all(tabs.map((tab) => tab.getDatabase()));
    expect(started('journal-dump old engine')).toBe(1);
    expect(await movedRows(second)).toEqual(before);
    await first.query(`UPDATE search_index SET title = 'from the first tab'`);
    expect((await second.query('SELECT title FROM search_index')).rows).toEqual([{ title: 'from the first tab' }]);
  }, 120_000);

  it('other tabs on the old build that save an edit while the data is read: the edit reaches the new database', async () => {
    await seedPg18();
    const before = await filesOfPg18();
    await editPg18(`UPDATE search_index SET title = 'saved meanwhile'`);
    const edited = await filesOfPg18();
    await writeFilesOfPg18(before);

    // The old engine lists the files, then reads them: the edit is saved in between, so the copy would mix the two.
    const { openKeyCursor } = IDBIndex.prototype;
    let lists = 0;
    vi.spyOn(IDBIndex.prototype, 'openKeyCursor').mockImplementation(function (this: IDBIndex, ...args) {
      const cursor = openKeyCursor.apply(this, args);
      // The first list is databaseFingerprint's.
      if (++lists === 2) void writeFilesOfPg18(edited);
      return cursor;
    });
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      expect((await db.query('SELECT title FROM search_index')).rows).toEqual([{ title: 'saved meanwhile' }]);
    });
    expect(started('journal-dump old engine')).toBe(1);
    // Nothing is left to sync from the old database.
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      await waitUntilDeleted(PLAIN_18);
    });
  }, 120_000);

  it('other tabs on the old build that save an edit after the data is read: the next launch syncs the edit', async () => {
    await seedPg18();
    let edit: Promise<void> | undefined;
    hooks.job = (type) => {
      if (type === 'journal-restore') edit = editPg18(`UPDATE search_index SET title = 'saved during the restore'`);
      return true;
    };
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      await edit;
    });
    await launch(async (db) => {
      expect(await majorOf(db)).toBe('18');
      expect((await db.query('SELECT title FROM search_index')).rows).toEqual([{ title: 'saved during the restore' }]);
    });
    expect(await databases()).toEqual([PLAIN_18, PLAIN_19]);
  }, 120_000);
});

describe('an encrypted database', () => {
  /** A stored value: bytes, or a data dir's file with its bytes. */
  const asText = (value: unknown) => {
    const bytes = value instanceof Uint8Array ? value : (value as { contents?: Uint8Array }).contents;
    return bytes ? Buffer.from(bytes).toString('latin1') : JSON.stringify(value);
  };

  /** All that is stored on the device, as text. */
  async function onDisk(): Promise<string> {
    const parts = [...storage.entries()].flat();
    for (const name of await databases()) {
      const db = await new Promise<IDBDatabase>((resolve) => {
        const request = indexedDB.open(name!);
        request.onsuccess = () => resolve(request.result);
      });
      for (const table of db.objectStoreNames) {
        const values = await new Promise<unknown[]>((resolve) => {
          const request = db.transaction(table).objectStore(table).getAll();
          request.onsuccess = () => resolve(request.result);
        });
        parts.push(...values.map(asText));
      }
      db.close();
    }
    return parts.join('\n');
  }

  it('is never unencrypted on disk, its dump included', async () => {
    onDesktop();
    await seedPg18(await newKey());
    // The browser may page a Blob's content to disk.
    const blobs: string[] = [];
    vi.stubGlobal('File', class extends File {
      constructor(parts: BlobPart[], name: string) {
        super(parts, name);
        blobs.push(String(parts));
      }
    });
    const written: string[] = [];
    const { put } = IDBObjectStore.prototype;
    vi.spyOn(IDBObjectStore.prototype, 'put').mockImplementation(function (this: IDBObjectStore, ...args) {
      written.push(asText(args[0]));
      return put.apply(this, args);
    });

    await launch(async (db) => expect(JSON.stringify(await allRows(db))).toContain(SECRET));

    expect(written.length).toBeGreaterThan(0);
    expect(written.join('\n')).not.toContain(SECRET);
    expect(blobs.join('\n')).not.toContain(SECRET);
    expect(await onDisk()).not.toContain(SECRET);
    // The search would find it: a plain database has it.
    resetDevice();
    await seedPg18();
    expect(await onDisk()).toContain(SECRET);
  }, 120_000);

  it('with a passphrase, asks for it once, and a wrong one leaves the old database', async () => {
    onDesktop('linux');
    native.answer = { passphrase: Array<number>(16).fill(3) };
    const { derivePassphraseKey } = await import('@/lib/db/databaseKey');
    const key = await importKek(await derivePassphraseKey('right', new Uint8Array(16).fill(3)));
    await seedPg18(key);
    const before = await rowsOfPg18(key);

    const tab = await openTab();
    await expect(tab.getDatabase()).rejects.toMatchObject({ name: 'PassphraseNeededError', isNew: false, wrong: false });
    const { setPassphrase } = await tab.run(() => import('@/lib/db/databaseKey'));
    setPassphrase('wrong');
    await expect(tab.retryDatabase()).rejects.toMatchObject({ name: 'PassphraseNeededError', isNew: false, wrong: true });
    expect(await databases()).toEqual(['journal-data.a', 'journal-data.b']);
    setPassphrase('right');
    // The dump, the restore and the open all take the one that was entered.
    const db = await tab.retryDatabase();
    expect(await majorOf(db)).toBe('19');
    expect(await movedRows(db)).toEqual(before);
  }, 120_000);
});

describe('a launch with nothing to move', () => {
  it('with nothing to move loads no old engine and takes no lock, on a new device and on a moved one', async () => {
    const expectPlainLaunch = () => launch(async (db) => {
      expect(await majorOf(db)).toBe('19');
      expect(workerLog).toEqual(['start live engine']);
      expect(locks.names).not.toContain('journal-db-migrate');
    });
    await expectPlainLaunch();
    expect(storage.get('journal-pglite-version')).toBe('0.6');
    workerLog.length = 0;
    await expectPlainLaunch();

    resetDevice();
    await seedPg18();
    await launch(async () => {});
    await launch(async () => waitUntilDeleted(PLAIN_18));
    workerLog.length = 0;
    locks.names = [];
    await expectPlainLaunch();
  }, 120_000);
});

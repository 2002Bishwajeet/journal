import type { IdbFs, MemoryFS } from '@electric-sql/pglite';
import type { DatabaseSource } from './databaseWorker';

/**
 * A boot timing mark from inside the worker (#901), posted to the page, which records it
 * as `journal-boot:<step>` (see createWorkerInstance). The time is absolute, as the
 * worker's clock starts later than the page's.
 */
export function markBoot(step: string) {
  postMessage({ type: 'journal-boot-mark', step, at: performance.timeOrigin + performance.now() });
}

const idbName = (dataDir: string) => dataDir.replace(/^idb:\/\//, '');

/** The engine's IndexedDB filesystem, timing its read of the data dir at startup. */
function timedIdbFs(EngineIdbFs: typeof IdbFs, name: string): IdbFs {
  return new (class extends EngineIdbFs {
    #flushing: Promise<unknown> = Promise.resolve();

    async initialSyncFs() {
      markBoot('db-idb-read');
      await super.initialSyncFs();
      markBoot('db-idb-loaded');
    }

    // Flushes run one at a time, so a 'journal-flush' (databaseWorker.ts) never overlaps the engine's own.
    syncToFs(relaxedDurability?: boolean) {
      const flush = this.#flushing.then(() => super.syncToFs(relaxedDurability));
      this.#flushing = flush.catch(() => {});
      return flush;
    }
  })(name);
}

export interface WorkerFs {
  fs: IdbFs | MemoryFS;
  /** Writes everything committed to IndexedDB, and resolves once it has it. */
  flush(): Promise<unknown>;
}

interface FsSource extends DatabaseSource {
  /** The store the key opens. */
  encryptedStore: string;
}

/**
 * The worker's filesystem: with a key (the native app) pglite-cipher's EncryptedFs, else the plain
 * data dir through the engine's own IdbFs. pglite-cipher is imported only on the encrypted path,
 * so the PWA never loads it.
 */
export async function createWorkerFs({ dataDir, key, encryptedStore }: FsSource, EngineIdbFs: typeof IdbFs): Promise<WorkerFs> {
  if (!key) {
    const fs = timedIdbFs(EngineIdbFs, idbName(dataDir!));
    return { fs, flush: () => fs.syncToFs() };
  }
  const { EncryptedFs, IndexedDbBackend } = await import('pglite-cipher');
  class TimedEncryptedFs extends EncryptedFs {
    async initialSyncFs() {
      markBoot('db-idb-read');
      await super.initialSyncFs();
      markBoot('db-idb-loaded');
    }
  }
  const fs = new TimedEncryptedFs({
    backend: IndexedDbBackend.pair(encryptedStore),
    key,
    mode: 'open-or-create',
    // Reading the blocks is the slow part of a large store's open (#1365): tell the page how far it is.
    onProgress: ({ phase, done, total }) => {
      if (phase === 'blocks') postMessage({ type: 'journal-open-progress', done, total });
    },
    // The store stopped syncing for good: tell the page, whose recovery reloads (#1467, dbHealth.ts).
    onFatal: (error) => postMessage({ type: 'journal-storage-error', text: `${error.name}: ${error.message}` }),
  });
  // Strict: the engine's own syncs under relaxedDurability are relaxed ones.
  return { fs, flush: () => fs.syncToFs(false) };
}

/**
 * A filesystem that only its `flush` writes to IndexedDB, not the engine's commits: for a database
 * that is only read (never flushed), or one that has to reach IndexedDB whole or not at all.
 */
export async function createDetachedFs({ dataDir, key, encryptedStore }: FsSource, mode: 'open' | 'create', EngineIdbFs: typeof IdbFs): Promise<WorkerFs> {
  if (!key) {
    class DetachedIdbFs extends EngineIdbFs {
      async syncToFs() {}
      flush = () => super.syncToFs(false);
    }
    const fs = new DetachedIdbFs(idbName(dataDir!));
    return { fs, flush: fs.flush };
  }
  const { EncryptedFs, IndexedDbBackend } = await import('pglite-cipher');
  class DetachedEncryptedFs extends EncryptedFs {
    async syncToFs() {}
    flush = () => super.syncToFs(false);
  }
  const fs = new DetachedEncryptedFs({ backend: IndexedDbBackend.pair(encryptedStore), key, mode });
  return { fs, flush: fs.flush };
}

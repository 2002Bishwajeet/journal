import type { PGlite } from '@electric-sql/pglite';
// Our copy of the leader loop, fixing a lock leak when a tab closes (see the file).
import { worker } from './pgliteWorkerHost';
import { markBoot } from './workerFs';

/** Which database the page asks for: the encrypted one its key opens, else a plain `idb://` data dir. */
export interface DatabaseSource {
  dataDir?: string;
  /** The native app's key (#1361), imported by the page from the OS keychain. */
  key?: CryptoKey;
}

export interface OpenedDatabase {
  pg: PGlite;
  /** Writes everything committed to IndexedDB, and resolves once it has it. */
  flush(): Promise<unknown>;
}

const postOpenError = (error: Error) => postMessage({ type: 'journal-open-error', name: error.name, message: error.message });

/** Serves the database that `open` gives to the page's PGliteWorker, and to those of the other tabs. */
export function serveDatabase<Options>(open: (options: Options) => Promise<OpenedDatabase>) {
  // Set once this tab's worker is the leader and Postgres is up on the loaded data dir:
  // a flush before the load would write an empty data dir over the stored one.
  let flushFs: (() => Promise<unknown>) | undefined;

  // e2e's syncToDisk (flushToIndexedDb in pglite.ts): under relaxedDurability the engine's
  // flushes are not awaited by anyone, so this flushes now and answers once IndexedDB has it.
  // A follower tab's worker has no data dir and answers at once.
  addEventListener('message', (event: MessageEvent<{ type?: string; id?: number }>) => {
    if (event.data?.type !== 'journal-flush') return;
    const { id } = event.data;
    void (flushFs?.() ?? Promise.resolve()).finally(() => postMessage({ type: 'journal-flushed', id }));
  });

  void worker({
    async init(options) {
      const { pg, flush } = await open(options as Options).catch((error: Error) => {
        postOpenError(error);
        // The page stops this worker.
        return new Promise<never>(() => {});
      });
      // Postgres is running on the loaded data dir.
      void pg.waitReady.then(
        () => {
          flushFs = flush;
          markBoot('db-open');
        },
        // Queries wait for a ready engine, so the page would wait forever: tell it why
        // (a damaged encrypted store is a CorruptStoreError, #1362).
        postOpenError,
      );
      return pg;
    },
  });
}

/**
 * Runs a job the page asks this worker for instead of a database (runJob in pglite.ts), and
 * answers with its result. Of an error only the name and message go back: PGlite's also has the SQL.
 */
export function serveJob<Job extends { type: string }>(
  type: Job['type'],
  run: (job: Job, onProgress: (percent: number) => void) => Promise<{ result?: unknown; transfer?: Transferable[] }>,
) {
  addEventListener('message', (event: MessageEvent<Job>) => {
    if (event.data?.type !== type) return;
    run(event.data, (percent) => postMessage({ type: 'journal-job-progress', percent })).then(
      ({ result, transfer = [] }) => postMessage({ type: 'journal-job-done', result }, { transfer }),
      (error: Error) => postMessage({ type: 'journal-job-error', name: error.name, message: error.message }),
    );
  });
}

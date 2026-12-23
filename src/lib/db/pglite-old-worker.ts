/**
 * The worker of the retired engines: apart from the live engine's (pglite-worker.ts), so the page can
 * stop one before it starts the other, and no launch loads this one unless it finds an old database.
 */
import { serveDatabase, serveJob } from './databaseWorker';
import { PG18_ENCRYPTED_STORE } from './localDatabases';
import { countOldChanges, dumpOldDatabase, openOldDatabase, type OldDatabase } from './oldEngines';
import { createWorkerFs } from './workerFs';

// The old database itself, for a launch that couldn't move it or that still has changes in it to sync.
serveDatabase<OldDatabase>((old) =>
  openOldDatabase(old, (EngineIdbFs) => createWorkerFs({ ...old, encryptedStore: PG18_ENCRYPTED_STORE }, EngineIdbFs)),
);

export interface DumpJob extends OldDatabase {
  type: 'journal-dump';
}

serveJob<DumpJob>('journal-dump', async (old) => {
  const result = await dumpOldDatabase(old);
  return { result, transfer: result.sql ? [result.sql.buffer] : [] };
});

export interface CountJob extends OldDatabase {
  type: 'journal-count-changes';
  /** The unsynced changes the new database already has. */
  known: string[];
}

serveJob<CountJob>('journal-count-changes', async ({ known, ...old }) => ({ result: await countOldChanges(old, known) }));

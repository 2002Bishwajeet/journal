import { PGlite, IdbFs } from '@electric-sql/pglite';
import { pg_trgm } from '@electric-sql/pglite/contrib/pg_trgm';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { live } from '@electric-sql/pglite/live';
import { serveDatabase, serveJob, type DatabaseSource } from './databaseWorker';
import { ENCRYPTED_STORE } from './localDatabases';
import { restoreDump, type DumpOrigin } from './restoreDump';
import { PGLITE_START_PARAMS } from './startParams';
import { createDetachedFs, createWorkerFs } from './workerFs';

serveDatabase<DatabaseSource>(async ({ dataDir, key }) => {
  const { fs, flush } = await createWorkerFs({ dataDir, key, encryptedStore: ENCRYPTED_STORE }, IdbFs);
  const pg = new PGlite({
    dataDir,
    // The same filesystem the engine picks for an idb:// dataDir, with the timing marks;
    // or the encrypted one, which has no dataDir.
    fs,
    // Without this every query waits for a full IndexedDB flush (~16 MB
    // rewritten per write). The trade-off is that COMMIT returns before the flush.
    relaxedDurability: true,
    startParams: PGLITE_START_PARAMS,
    extensions: { pg_trgm, unaccent, live },
  });
  return { pg, flush };
});

export interface RestoreJob extends DatabaseSource, DumpOrigin {
  type: 'journal-restore';
  sql: Uint8Array;
}

// The second half of a move from an older engine (moveDatabase in pglite.ts). Nothing is stored until
// the whole database is restored, and then in one IndexedDB transaction.
serveJob<RestoreJob>('journal-restore', async ({ dataDir, key, sql, fingerprint, unsynced }, onProgress) => {
  const { fs, flush } = await createDetachedFs({ dataDir, key, encryptedStore: ENCRYPTED_STORE }, 'create', IdbFs);
  const pg = await PGlite.create({
    fs,
    // Rows restored into a table made in the same transaction then skip the WAL, which would double the memory.
    startParams: [...PGLITE_START_PARAMS, '-c', 'wal_level=minimal', '-c', 'max_wal_senders=0'],
    extensions: { pg_trgm, unaccent },
  });
  await restoreDump(pg, sql, { fingerprint, unsynced }, onProgress);
  await pg.exec('CHECKPOINT');
  await flush();
  return {};
});

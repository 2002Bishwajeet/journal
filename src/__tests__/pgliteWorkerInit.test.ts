/**
 * The worker's init() is the only place an option can be dropped on its way to
 * the engine: PGliteWorker posts every option except `extensions` to the worker
 * verbatim, but init() picks the fields it passes to `new PGlite({...})` by
 * hand. Without relaxed durability every query would wait for an IndexedDB flush.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

type InitOptions = { dataDir?: string; key?: CryptoKey };

type InitFn = (options: InitOptions) => Promise<unknown>;

const mocks = {
  pgliteArgs: [] as Array<Record<string, unknown>>,
  flushLog: [] as string[],
  cipherLoads: 0,
  // What the engine fails to open its database with.
  openError: null as Error | null,
};

/** Loads pglite-worker.ts with the engine and worker runtime stubbed out. */
async function loadWorkerInit(): Promise<InitFn> {
  vi.resetModules();
  mocks.pgliteArgs = [];
  mocks.flushLog = [];
  mocks.cipherLoads = 0;
  // A local, assigned only inside the mock factory below: resetting a property
  // here instead would pin its type for the rest of this function.
  let captured: InitFn | undefined;
  vi.doMock('@electric-sql/pglite', () => ({
    PGlite: class FakePGlite {
      static defaultStartParams = ['--single'];
      waitReady = mocks.openError ? Promise.reject(mocks.openError) : Promise.resolve();
      static create = async (options: Record<string, unknown>) => new FakePGlite(options);
      transaction = (run: (tx: FakePGlite) => Promise<void>) => run(this);
      // The engine asks its filesystem to flush after each query.
      exec = async () => {
        mocks.flushLog.push('sql');
        await (mocks.pgliteArgs[0].fs as { syncToFs(relaxed: boolean): Promise<void> }).syncToFs(true);
      };
      query = async () => {};
      constructor(options: Record<string, unknown>) {
        mocks.pgliteArgs.push(options);
      }
    },
    IdbFs: class FakeIdbFs {
      dataDir: string;
      constructor(dataDir: string) {
        this.dataDir = dataDir;
      }
      async syncToFs() {
        mocks.flushLog.push('start');
        await new Promise((resolve) => setTimeout(resolve, 5));
        mocks.flushLog.push('end');
      }
    },
  }));
  // The real worker() wires up postMessage handlers; capture the callback instead.
  vi.doMock('../lib/db/pgliteWorkerHost', () => ({
    worker: ({ init }: { init: InitFn }) => {
      captured = init;
    },
  }));
  vi.doMock('@electric-sql/pglite/contrib/pg_trgm', () => ({ pg_trgm: { name: 'pg_trgm' } }));
  vi.doMock('@electric-sql/pglite/live', () => ({ live: { name: 'live' } }));
  vi.doMock('pglite-cipher', () => {
    mocks.cipherLoads++;
    return {
      EncryptedFs: class FakeEncryptedFs {
        options: Record<string, unknown>;
        constructor(options: Record<string, unknown>) {
          this.options = options;
        }
        async syncToFs(relaxed?: boolean) {
          mocks.flushLog.push(`sync:${relaxed}`);
        }
      },
      IndexedDbBackend: { pair: (name: string) => [`${name}.a`, `${name}.b`] },
    };
  });
  await import('../lib/db/pglite-worker');
  if (!captured) throw new Error('pglite-worker did not register an init callback');
  return captured;
}

beforeEach(() => {
  mocks.pgliteArgs = [];
  mocks.openError = null;
  // The worker posts its boot timing marks to the page.
  vi.stubGlobal('postMessage', vi.fn());
  // ...and listens for the page's flush requests (#833).
  vi.stubGlobal('addEventListener', vi.fn());
});

describe('pglite worker init', () => {
  it('passes relaxed durability to the engine by default', async () => {
    const init = await loadWorkerInit();

    await init({ dataDir: 'idb://journal-db-pg19' });

    expect(mocks.pgliteArgs[0].dataDir).toBe('idb://journal-db-pg19');
    expect(mocks.pgliteArgs[0].relaxedDurability).toBe(true);
  });

  it('stores a restored database in one flush, once every statement ran, and only then answers (#1731)', async () => {
    await loadWorkerInit();
    const answer = new Promise((resolve) => vi.mocked(postMessage).mockImplementation((message) => {
      if ((message as { type: string }).type !== 'journal-job-progress') resolve(message);
    }));

    for (const [type, listener] of vi.mocked(addEventListener).mock.calls) {
      if (type === 'message') (listener as unknown as (event: { data: unknown }) => void)({
        data: { type: 'journal-restore', dataDir: 'idb://journal-db-pg19', sql: new TextEncoder().encode('CREATE TABLE notes ();'), fingerprint: 'f', unsynced: [] },
      });
    }

    expect(await answer).toEqual({ type: 'journal-job-done', result: undefined });
    expect(mocks.flushLog).toEqual(['sql', 'sql', 'sql', 'start', 'end']);
  });

  it("keeps the engine's start flags and turns WAL recycling off, so a checkpoint deletes old WAL (#1054)", async () => {
    const init = await loadWorkerInit();

    await init({ dataDir: 'idb://journal-db-pg19' });

    expect(mocks.pgliteArgs[0].startParams).toEqual(['--single', '-c', 'wal_recycle=off']);
  });

  it('opens the same IndexedDB data dir through its filesystem and marks when Postgres is up', async () => {
    const init = await loadWorkerInit();

    await init({ dataDir: 'idb://journal-db-pg19' });
    await Promise.resolve();

    expect((mocks.pgliteArgs[0].fs as { dataDir: string }).dataDir).toBe('journal-db-pg19');
    expect(postMessage).toHaveBeenCalledWith(expect.objectContaining({ type: 'journal-boot-mark', step: 'db-open' }));
    // The PWA's plain database never loads the encryption package (#1361).
    expect(mocks.cipherLoads).toBe(0);
  });

  it("opens the desktop app's encrypted store with the page's key, relaxed, without a data dir (#1361)", async () => {
    const init = await loadWorkerInit();
    const key = { type: 'secret' } as CryptoKey;

    await init({ key });

    expect(mocks.cipherLoads).toBe(1);
    expect(mocks.pgliteArgs[0].dataDir).toBeUndefined();
    expect(mocks.pgliteArgs[0].relaxedDurability).toBe(true);
    expect((mocks.pgliteArgs[0].fs as { options: unknown }).options).toEqual({
      backend: ['journal-data-19.a', 'journal-data-19.b'],
      key,
      mode: 'open-or-create',
      onProgress: expect.any(Function),
      onFatal: expect.any(Function),
    });
  });

  it('tells the page when the encrypted store stops syncing for good, so it can reload (#1467)', async () => {
    const init = await loadWorkerInit();
    await init({ key: { type: 'secret' } as CryptoKey });
    const { onFatal } = (mocks.pgliteArgs[0].fs as { options: { onFatal(error: Error): void } }).options;

    onFatal(Object.assign(new Error('a newer store was written'), { name: 'StaleWriterError' }));
    expect(postMessage).toHaveBeenCalledWith({ type: 'journal-storage-error', text: 'StaleWriterError: a newer store was written' });
  });

  it("tells the page how far the encrypted store's blocks are read, not its table (#1365)", async () => {
    const init = await loadWorkerInit();
    await init({ key: { type: 'secret' } as CryptoKey });
    const { onProgress } = (mocks.pgliteArgs[0].fs as { options: { onProgress(p: { phase: string; done: number; total: number }): void } }).options;

    onProgress({ phase: 'table', done: 1, total: 2 });
    expect(postMessage).not.toHaveBeenCalledWith(expect.objectContaining({ type: 'journal-open-progress' }));
    onProgress({ phase: 'blocks', done: 30, total: 120 });
    expect(postMessage).toHaveBeenCalledWith({ type: 'journal-open-progress', done: 30, total: 120 });
  });

  it("tells the page why the engine couldn't open the database, as its queries would wait forever (#1362)", async () => {
    mocks.openError = Object.assign(new Error('a record was changed'), { name: 'CorruptStoreError' });
    const init = await loadWorkerInit();

    await init({ key: { type: 'secret' } as CryptoKey });
    await Promise.resolve();

    expect(postMessage).toHaveBeenCalledWith({ type: 'journal-open-error', name: 'CorruptStoreError', message: 'a record was changed' });
    expect(postMessage).not.toHaveBeenCalledWith(expect.objectContaining({ step: 'db-open' }));
  });

  it('answers a flush request with a strict sync of the encrypted store (#1361)', async () => {
    const init = await loadWorkerInit();
    const onMessage = vi.mocked(addEventListener).mock.calls.find(([type]) => type === 'message')![1] as unknown as (event: { data: unknown }) => void;
    await init({ key: { type: 'secret' } as CryptoKey });
    await Promise.resolve();

    const answer = new Promise((resolve) => vi.mocked(postMessage).mockImplementation((message) => {
      if ((message as { type: string }).type === 'journal-flushed') resolve(message);
    }));
    onMessage({ data: { type: 'journal-flush', id: 3 } });

    expect(await answer).toEqual({ type: 'journal-flushed', id: 3 });
    expect(mocks.flushLog).toEqual(['sync:false']);
  });

  it('runs IndexedDB flushes one at a time, and answers a flush request once its flush is done (#833)', async () => {
    const init = await loadWorkerInit();
    const onMessage = vi.mocked(addEventListener).mock.calls.find(([type]) => type === 'message')![1] as unknown as (event: { data: unknown }) => void;
    const flushed = () => new Promise((resolve) => vi.mocked(postMessage).mockImplementation((message) => {
      if ((message as { type: string }).type === 'journal-flushed') resolve(message);
    }));

    // Before Postgres is up there is nothing to flush: a flush then would overwrite the stored data dir.
    let answer = flushed();
    onMessage({ data: { type: 'journal-flush', id: 1 } });
    expect(await answer).toEqual({ type: 'journal-flushed', id: 1 });
    expect(mocks.flushLog).toEqual([]);

    await init({ dataDir: 'idb://journal-db-pg19' });
    await Promise.resolve();
    const fs = mocks.pgliteArgs[0].fs as { syncToFs(relaxed?: boolean): Promise<void> };
    answer = flushed();
    const engineFlush = fs.syncToFs(true);
    onMessage({ data: { type: 'journal-flush', id: 2 } });
    expect(await answer).toEqual({ type: 'journal-flushed', id: 2 });
    await engineFlush;
    expect(mocks.flushLog).toEqual(['start', 'end', 'start', 'end']);
  });
});

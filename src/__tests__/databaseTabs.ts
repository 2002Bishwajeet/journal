/**
 * Runs the app's boot (pglite.ts) with the real engines, workers and IndexedDB code in one Node
 * process. Each worker module is evaluated in a scope of its own, which `postMessage`, the message
 * events, the Web Locks and the BroadcastChannels of that worker belong to, so stopping the worker
 * ends them as a browser does. IndexedDB is fake-indexeddb.
 */
import 'fake-indexeddb/auto';
import { AsyncLocalStorage } from 'node:async_hooks';
import { vi } from 'vitest';

type Listener = (event: MessageEvent) => void;

/** A page or a worker: what ends with it. */
class Scope {
  stopped = false;
  channels: BroadcastChannel[] = [];
  connections: IDBDatabase[] = [];
  transactions: IDBTransaction[] = [];
  timers: NodeJS.Timeout[] = [];
  /** Null for a page, whose events are the window's. */
  readonly messages: { listeners: Listener[]; post(data: unknown): void } | null;

  constructor(post?: (data: unknown) => void) {
    this.messages = post ? { listeners: [], post } : null;
  }

  end() {
    this.stopped = true;
    // Any of these would keep its engine, about 250 MB, in memory.
    this.channels.splice(0).forEach((channel) => channel.close());
    // A write it is in the middle of never happens, and it hears nothing of that.
    for (const transaction of this.transactions.splice(0)) {
      const { _requests } = transaction as unknown as { _requests: { request: IDBRequest }[] };
      for (const target of [transaction, ..._requests.map(({ request }) => request)]) target.dispatchEvent = () => true;
      transaction.abort();
    }
    this.connections.forEach((connection) => connection.close());
    this.timers.forEach(clearTimeout);
    this.messages?.listeners.splice(0);
    locks.releaseAll(this);
  }
}

const scopes = new AsyncLocalStorage<Scope>();

interface LockRequest {
  name: string;
  scope: Scope | undefined;
  grant(): void;
  release(): void;
}

/** Web Locks for exclusive locks, which Node 22 lacks. A stopped worker's locks are free again. */
export class FakeLocks {
  #held = new Map<string, LockRequest>();
  #queue: LockRequest[] = [];
  names: string[] = [];

  request = <T>(name: string, ...rest: [LockOptions, (lock: { name: string } | null) => T] | [(lock: { name: string } | null) => T]): Promise<T> => {
    const callback = rest.at(-1) as (lock: { name: string } | null) => T;
    const options = rest.length === 2 ? (rest[0] as LockOptions) : {};
    this.names.push(name);
    if (options.ifAvailable && this.#held.has(name)) return Promise.resolve(callback(null));
    return new Promise<T>((resolve, reject) => {
      const lock: LockRequest = {
        name,
        scope: scopes.getStore(),
        grant: () => {
          this.#held.set(name, lock);
          // A worker stopped before its turn never gets it.
          Promise.resolve().then(() => (lock.scope?.stopped ? new Promise<never>(() => {}) : callback({ name }))).then(resolve, reject).finally(lock.release);
        },
        release: () => {
          if (this.#held.get(name) !== lock) return;
          this.#held.delete(name);
          const next = this.#queue.findIndex((waiting) => waiting.name === name);
          if (next !== -1) this.#queue.splice(next, 1)[0].grant();
        },
      };
      options.signal?.addEventListener('abort', () => {
        const waiting = this.#queue.indexOf(lock);
        if (waiting === -1) return;
        this.#queue.splice(waiting, 1);
        reject(options.signal!.reason);
      });
      if (this.#held.has(name)) this.#queue.push(lock);
      else lock.grant();
    });
  };

  query = async () => ({ held: [...this.#held.keys()].map((name) => ({ name })), pending: this.#queue.map(({ name }) => ({ name })) });

  /** What a browser does when a worker or a page ends. */
  releaseAll(scope: Scope | undefined) {
    this.#queue = this.#queue.filter((lock) => lock.scope !== scope);
    for (const lock of [...this.#held.values()]) if (lock.scope === scope) lock.release();
  }
}

const OLD = 'old engine';
const LIVE = 'live engine';

/** What the workers did, in order: `start` and `stop` of an engine's worker, and the jobs sent to it. */
export const workerLog: string[] = [];
const running = new Set<FakeWorker>();
const pages = new Set<Scope>();
/** What a test does as the page starts a worker or sends it a job. Returning false keeps the job from the worker. */
export const hooks: { start(worker: FakeWorker): void; job(type: string, worker: FakeWorker): boolean } = {
  start: () => {},
  job: () => true,
};
const stopped = () => scopes.getStore()?.stopped === true;

/**
 * What IndexedDB is to a stopped worker, whose engine lives on in this process where a browser would have
 * ended it: every property and result is this again, and no event or promise of it ever comes.
 */
const silence: never = new Proxy(() => {}, { get: () => silence, apply: () => silence, set: () => true }) as never;

/** Connections the test itself opened, which a tab must not find open. */
let testConnections: IDBDatabase[] = [];
const { open } = IDBFactory.prototype;
IDBFactory.prototype.open = function (...args) {
  if (stopped()) return silence;
  const connections = scopes.getStore()?.connections ?? testConnections;
  const request = open.apply(this, args);
  request.addEventListener('success', () => connections.push(request.result));
  return request;
};

const { transaction } = IDBDatabase.prototype;
IDBDatabase.prototype.transaction = function (...args) {
  if (stopped()) return silence;
  const started = transaction.apply(this, args);
  const running = scopes.getStore()?.transactions;
  running?.push(started);
  const end = () => running?.splice(running.indexOf(started), 1);
  started.addEventListener('complete', end);
  started.addEventListener('abort', end);
  return started;
};

// PGlite reads the times of a data dir's 1,100 files on every flush, and fake-indexeddb's cursors search
// the whole index for each step: this one goes over the index once.
IDBIndex.prototype.openKeyCursor = function () {
  const { records } = (this as unknown as { _rawIndex: { records: { values(): Iterable<{ key: IDBValidKey; value: IDBValidKey }> } } })._rawIndex;
  const cursor = { result: null as object | null, onsuccess: null as unknown as (event: object) => void };
  this.count().onsuccess = () => {
    for (const { key, value } of records.values()) {
      cursor.result = { key, primaryKey: value, continue() {} };
      cursor.onsuccess({ target: cursor });
    }
    cursor.result = null;
    cursor.onsuccess({ target: cursor });
  };
  return cursor as unknown as IDBRequest<IDBCursor | null>;
};

export class FakeWorker extends EventTarget {
  readonly engine: string;
  #page: Scope | undefined;
  #scope!: Scope;
  #ready!: Promise<unknown>;
  static #count = 0;

  constructor(url: URL) {
    super();
    const old = url.pathname.endsWith('/pglite-old-worker.ts');
    this.engine = old ? OLD : LIVE;
    workerLog.push(`start ${this.engine}`);
    running.add(this);
    this.#page = scopes.getStore();
    this.#scope = new Scope((data) => {
      setTimeout(() => {
        if (this.#scope.stopped) return;
        const event = new MessageEvent('message', { data });
        if (this.#page) scopes.run(this.#page, () => this.dispatchEvent(event));
        else this.dispatchEvent(event);
      });
    });
    hooks.start(this);
    if (this.#scope.stopped) return;
    const copy = `?worker-copy=${++FakeWorker.#count}`;
    this.#ready = scopes.run(this.#scope, () =>
      old ? import(/* @vite-ignore */ `../lib/db/pglite-old-worker.ts${copy}`) : import(/* @vite-ignore */ `../lib/db/pglite-worker.ts${copy}`),
    );
  }

  postMessage(data: { type: string }) {
    if (data.type.startsWith('journal-') && data.type !== 'journal-flush') {
      workerLog.push(`${data.type} ${this.engine}`);
      if (!hooks.job(data.type, this)) return;
    }
    void this.#ready.then(() => this.#deliver(data));
  }

  #deliver(data: unknown) {
    if (this.#scope.stopped) return;
    const event = new MessageEvent('message', { data });
    scopes.run(this.#scope, () => [...this.#scope.messages!.listeners].forEach((listener) => listener(event)));
  }

  /** The worker's script failed to load, as offline. */
  fail() {
    this.dispatchEvent(new Event('error'));
  }

  terminate() {
    if (!running.delete(this)) return;
    workerLog.push(`stop ${this.engine}`);
    this.#scope.end();
  }
}

export let locks = new FakeLocks();
const RealBroadcastChannel = globalThis.BroadcastChannel;
const realSetTimeout = globalThis.setTimeout;
let page = new EventTarget();
/** This device's localStorage, which outlives a launch. */
export const storage = new Map<string, string>();

/** Defines a global that only pages see, not workers nor the test, as the engines look for it. */
function stubPageGlobal(name: string, value: unknown) {
  const get = () => (scopes.getStore()?.messages === null ? value : undefined);
  Object.defineProperty(globalThis, name, { get, configurable: true });
}

/** Makes the device's pages those of the native app. */
export const inNativeApp = (platform: string) =>
  stubPageGlobal('window', { __JOURNAL_NATIVE__: { platform }, __TAURI_INTERNALS__: {}, location: new URL('https://journal.test/') });

/** A device with nothing on it. */
export function resetDevice() {
  closeTabs();
  globalThis.indexedDB = new IDBFactory();
  storage.clear();
  workerLog.length = 0;
  locks = new FakeLocks();
  hooks.start = () => {};
  hooks.job = () => true;
  page = new EventTarget();
  vi.stubGlobal('Worker', FakeWorker);
  vi.stubGlobal('navigator', { locks });
  vi.stubGlobal('setTimeout', (...args: Parameters<typeof setTimeout>) => {
    const timer = realSetTimeout(...args);
    scopes.getStore()?.timers.push(timer);
    return timer;
  });
  vi.stubGlobal('postMessage', (data: unknown) => scopes.getStore()?.messages?.post(data));
  vi.stubGlobal('addEventListener', (type: string, listener: Listener, options?: { once?: boolean }) => {
    const listeners = scopes.getStore()?.messages?.listeners;
    if (!listeners) return page.addEventListener(type, listener as EventListener, options);
    const once: Listener = (event) => {
      listeners.splice(listeners.indexOf(once), 1);
      listener(event);
    };
    listeners.push(options?.once ? once : listener);
  });
  vi.stubGlobal('removeEventListener', page.removeEventListener.bind(page));
  stubPageGlobal('window', undefined);
  stubPageGlobal('document', Object.assign(new EventTarget(), { visibilityState: 'visible' }));
  vi.stubGlobal('localStorage', {
    get length() { return storage.size; },
    key: (i: number) => [...storage.keys()][i] ?? null,
    getItem: (key: string) => storage.get(key) ?? null,
    setItem: (key: string, value: string) => void storage.set(key, value),
    removeItem: (key: string) => void storage.delete(key),
  });
  vi.stubGlobal('sessionStorage', { getItem: () => null, setItem: () => {}, removeItem: () => {} });
  vi.stubGlobal('BroadcastChannel', class extends RealBroadcastChannel {
    constructor(name: string) {
      super(name);
      scopes.getStore()?.channels.push(this);
      if (stopped()) this.close();
    }

    postMessage(data: unknown) {
      if (!stopped()) super.postMessage(data);
    }
  });
}

/** Every page ends, or crashes: its workers and locks go with it, whatever they were doing. */
export function closeTabs() {
  for (const worker of running) worker.terminate();
  for (const scope of pages) scope.end();
  pages.clear();
}

/** Dispatches a page event, as `pagehide` with `persisted`. */
export const pageEvent = (type: string, init: object = {}) => page.dispatchEvent(Object.assign(new Event(type), init));

/** Opens the app in a new tab: module state of its own, and the device's storage. */
export async function openTab() {
  testConnections.forEach((connection) => connection.close());
  testConnections = [];
  const scope = new Scope();
  pages.add(scope);
  vi.resetModules();
  const app = await scopes.run(scope, () => import('@/lib/db/pglite'));
  const inTab = <Args extends unknown[], Result>(run: (...args: Args) => Result) => (...args: Args) => scopes.run(scope, () => run(...args));
  return {
    getDatabase: inTab(app.getDatabase),
    retryDatabase: inTab(app.retryDatabase),
    flushToIndexedDb: inTab(app.flushToIndexedDb),
    deleteOtherDatabases: inTab(app.deleteOtherDatabases),
    isLeftoverSession: app.isLeftoverSession,
    /** Runs `run` as this tab's own code. */
    run: <Result>(run: () => Result) => scopes.run(scope, run),
  };
}

/** Whether a worker of either kind was ever running next to one of the other. */
export function enginesOverlapped(): boolean {
  let alive: string[] = [];
  return workerLog.some((entry) => {
    const [event, ...engine] = entry.split(' ');
    if (event === 'start') alive.push(engine.join(' '));
    if (event === 'stop') alive = alive.filter((_, i) => i !== alive.indexOf(engine.join(' ')));
    return new Set(alive).size > 1;
  });
}

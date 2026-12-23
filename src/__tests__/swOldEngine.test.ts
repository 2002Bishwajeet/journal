/**
 * #1731: the first launch of a new build moves the PostgreSQL 18 database, for which it needs the
 * retired engine. That launch may be offline, and the engine is not in the precache, so the service
 * worker gets it while the new build installs, on a device that has such a database.
 */
import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { RouteMatchCallback } from 'workbox-core';

const { precached, routes } = vi.hoisted(() => ({ precached: [] as unknown[], routes: [] as unknown[][] }));

vi.mock('workbox-precaching', () => ({
    precacheAndRoute: (files: unknown[]) => precached.push(...files),
    cleanupOutdatedCaches: vi.fn(),
    createHandlerBoundToURL: vi.fn(() => () => new Response('shell')),
    matchPrecache: vi.fn(),
}));
vi.mock('workbox-routing', async (importOriginal) => ({
    ...(await importOriginal<typeof import('workbox-routing')>()),
    registerRoute: (...args: unknown[]) => routes.push(args),
}));

const APP = { url: 'assets/pglite-abcd1234.wasm', revision: null };
const OLD = { url: 'assets/pglite-v5/pglite-old-worker-abcd1234.js', revision: null };

const listeners = new Map<string, (event: { waitUntil(work: Promise<unknown>): void }) => void>();
const cached = new Map<string, string[]>();

/** Dispatches a service worker event, and waits for the work it holds the worker for. */
const dispatch = (type: string) => new Promise<unknown>((resolve) => listeners.get(type)!({ waitUntil: (work) => resolve(work) }));

const leaveOldDatabase = () => new Promise<void>((resolve) => {
    indexedDB.open('/pglite/journal-db-pg18').onsuccess = (event) => {
        (event.target as IDBOpenDBRequest).result.close();
        resolve();
    };
});

beforeEach(async () => {
    globalThis.indexedDB = new IDBFactory();
    precached.length = 0;
    routes.length = 0;
    cached.clear();
    vi.stubGlobal('self', {
        __WB_MANIFEST: [APP, OLD],
        addEventListener: (type: string, listener: never) => listeners.set(type, listener),
        location: new URL('https://journal.example/sw.js'),
        clients: { claim: async () => {} },
    });
    vi.stubGlobal('caches', {
        open: async (name: string) => ({ addAll: async (urls: string[]) => void cached.set(name, urls) }),
        keys: async () => [...cached.keys()],
        delete: async (name: string) => cached.delete(name),
    });
    vi.resetModules();
    await import('@/sw');
});

describe('service worker: the engine of the PostgreSQL 18 databases', () => {
    it('is never in the precache', () => {
        expect(precached).toEqual([APP]);
    });

    it('is cached while a new build installs, and kept, on a device whose database still has to move', async () => {
        await leaveOldDatabase();
        await dispatch('install');
        expect(cached.get('old-engine')).toEqual([`/${OLD.url}`]);
        await dispatch('activate');
        expect(cached.has('old-engine')).toBe(true);
    });

    it('is not downloaded on a device without such a database, and a copy left there goes', async () => {
        await dispatch('install');
        expect(cached.size).toBe(0);
        cached.set('old-engine', [OLD.url]);
        await dispatch('activate');
        expect(cached.has('old-engine')).toBe(false);
    });

    it('does not stop the new build from installing when it cannot be downloaded', async () => {
        await leaveOldDatabase();
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.stubGlobal('caches', { open: async () => ({ addAll: () => Promise.reject(new TypeError('Failed to fetch')) }) });
        await expect(dispatch('install')).resolves.toBeUndefined();
        expect(warn).toHaveBeenCalled();
    });

    it('is served from that cache first', () => {
        const matches = (pathname: string) => routes.filter(([match]) => typeof match === 'function'
            && (match as RouteMatchCallback)({ url: new URL(pathname, 'https://journal.example'), sameOrigin: true, request: { destination: 'worker', mode: 'cors' } as Request, event: {} as ExtendableEvent }));
        const [, handler] = matches(`/${OLD.url}`)[0];
        expect((handler as { cacheName: string }).cacheName).toBe('old-engine');
        expect((matches(`/${APP.url}`)[0]?.[1] as { cacheName: string } | undefined)?.cacheName).not.toBe('old-engine');
    });
});

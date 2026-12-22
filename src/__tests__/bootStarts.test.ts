// @vitest-environment happy-dom
/**
 * Settings → Diagnostics lists the last starts and where each one spent its time (#1655).
 * Each test loads the module again, which is what a new page load does.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { BOOT_STARTS_KEY } from '@/lib/storage';

const db = vi.hoisted(() => ({ getDatabase: vi.fn(), appendLog: vi.fn() }));
vi.mock('@/lib/db/pglite', () => ({ getDatabase: db.getDatabase }));
vi.mock('@/lib/diagnostics/logBuffer', () => ({ appendLog: db.appendLog }));

async function newPage(path = '/') {
    vi.resetModules();
    window.history.replaceState(null, '', path);
    delete window.__JOURNAL_RELOADED__;
    const boot = await import('@/lib/bootProgress');
    const reload = await import('@/lib/reloadReason');
    return { ...boot, ...reload };
}

beforeEach(() => {
    localStorage.clear();
    vi.restoreAllMocks();
    db.getDatabase.mockClear();
    db.appendLog.mockClear();
});

let clock = 1_000_000;
/** Each page load has its own time origin, which is what tells two starts apart. */
function nextOrigin() {
    clock += 1000;
    vi.spyOn(performance, 'timeOrigin', 'get').mockReturnValue(clock);
    return clock;
}

describe('the recorded starts', () => {
    it('keeps the last 10 starts across launches, the oldest going first', async () => {
        const origins: number[] = [];
        for (let i = 0; i < 12; i++) {
            origins.push(nextOrigin());
            const page = await newPage();
            page.markBoot('react', 10);
            page.markBoot('ui', 100 + i);
        }
        const { readBootStarts } = await newPage();
        expect(readBootStarts().map((start) => start.at)).toEqual(origins.slice(-10));
        expect(readBootStarts().at(-1)!.steps).toEqual([['react', 10], ['ui', 111]]);
    });

    it('lists a start that never finishes with the steps it reached', async () => {
        nextOrigin();
        const page = await newPage();
        page.markBoot('react', 10);
        page.reportBootPhase('db-start');

        const { readBootStarts } = await newPage();
        const [start] = readBootStarts();
        expect(start.steps.map(([step]) => step)).toEqual(['react', 'db-start']);
    });

    it('keeps one entry per page load and the first time of each step', async () => {
        nextOrigin();
        const page = await newPage();
        page.markBoot('ui', 100);
        page.markBoot('ui', 900);
        page.markBoot('db-connected', 950);
        expect(page.readBootStarts()).toMatchObject([{ steps: [['ui', 100], ['db-connected', 950]] }]);
    });

    it('does not bring back a list that sign-out cleared', async () => {
        nextOrigin();
        const page = await newPage();
        page.markBoot('ui', 100);
        localStorage.removeItem(BOOT_STARTS_KEY);
        page.markBoot('db-connected', 950);
        expect(page.readBootStarts()).toEqual([]);
    });

    it.each(['/share/frodo.dotyou.cloud/abc', '/welcome', '/capture', '/auth/finalize'])(
        'records nothing for %s, which never shows the app',
        async (path) => {
            const page = await newPage(path);
            page.markBoot('react', 10);
            expect(page.readBootStarts()).toEqual([]);
        },
    );

    it('drops a start that turns out to be signed out', async () => {
        nextOrigin();
        const page = await newPage();
        page.markBoot('react', 10);
        page.dropBootStart();
        page.markBoot('query-cache', 20);
        expect(page.readBootStarts()).toEqual([]);
    });

    it('says whether the page was opened or reloaded, and why', async () => {
        vi.spyOn(console, 'warn').mockImplementation(() => {});
        vi.spyOn(window.location, 'reload').mockImplementation(() => {});
        nextOrigin();
        const first = await newPage();
        first.installReloadLog();
        first.markBoot('react', 10);
        first.reloadPage('freeze-resume');

        nextOrigin();
        const second = await newPage();
        second.installReloadLog();
        second.markBoot('react', 10);
        expect(second.readBootStarts().map((start) => start.why)).toEqual(['open', 'freeze-resume']);

        // The native app says why only after the page it loaded again has started.
        nextOrigin();
        const third = await newPage();
        third.installReloadLog();
        third.markBoot('react', 10);
        window.__JOURNAL_RELOADED__!('content-process-terminated');
        expect(third.readBootStarts().at(-1)!.why).toBe('content-process-terminated');
    });

    it('calls a reload without a recorded reason a reload', async () => {
        nextOrigin();
        vi.spyOn(performance, 'getEntriesByType').mockReturnValue([{ type: 'reload' } as unknown as PerformanceEntry]);
        const page = await newPage();
        page.markBoot('react', 10);
        expect(page.readBootStarts()[0].why).toBe('reload');
    });

    it('records with no database write before the app is shown', async () => {
        nextOrigin();
        const error = vi.spyOn(console, 'error');
        const warn = vi.spyOn(console, 'warn');
        const page = await newPage();
        page.installReloadLog();
        for (const step of ['react', 'query-cache', 'ui']) page.markBoot(step);

        expect(page.readBootStarts()[0].steps).toHaveLength(3);
        expect(db.getDatabase).not.toHaveBeenCalled();
        // The console capture saves warnings and errors to the database.
        expect(db.appendLog).not.toHaveBeenCalled();
        expect(warn).not.toHaveBeenCalled();
        expect(error).not.toHaveBeenCalled();
    });
});

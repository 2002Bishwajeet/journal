// @vitest-environment happy-dom
/** #1731: while the notes move to a new database engine, the splash says so, and doesn't call the wait a hang. */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { getDatabaseUpdate, reportDatabaseUpdate } from '@/lib/bootProgress';
import { SplashScreen, BOOT_TIMEOUT_MS } from '@/components/layout/SplashScreen';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let host: HTMLElement;
let root: Root;

beforeEach(async () => {
  vi.useFakeTimers();
  host = document.createElement('div');
  root = createRoot(host);
  await act(async () => root.render(createElement(SplashScreen)));
});

afterEach(async () => {
  await act(async () => {
    reportDatabaseUpdate(null);
    root.unmount();
  });
  vi.useRealTimers();
});

const update = (percent: number | null) => act(async () => reportDatabaseUpdate(percent));
const wait = (ms: number) => act(async () => vi.advanceTimersByTime(ms));
const stalled = () => host.textContent!.includes('taking too long to open');

describe('SplashScreen database update', () => {
  it('shows that the database is being updated, and how far it is, until it is done', async () => {
    expect(host.textContent).not.toContain('Updating');

    await update(0);
    expect(host.textContent).toContain('Updating your notes database… 0%');
    await update(62);
    expect(host.textContent).toContain('Updating your notes database… 62%');

    await update(null);
    expect(getDatabaseUpdate()).toBeNull();
    expect(host.textContent).not.toContain('Updating');
  });

  it('tells a screen reader once, not at every percent', async () => {
    // A region that is added together with its text is not announced.
    const status = host.querySelector('[role="status"]')!;
    expect(status.textContent).toBe('');
    await update(10);
    expect(status.textContent).toBe('Updating your notes database…');
    await update(20);
    expect(status.textContent).toBe('Updating your notes database…');
    expect(host.contains(status)).toBe(true);
  });

  it('never calls a long update a hang, but does call the boot after it one', async () => {
    await wait(BOOT_TIMEOUT_MS - 1000);
    await update(5);
    await wait(BOOT_TIMEOUT_MS * 10);
    expect(stalled()).toBe(false);

    await update(null);
    await wait(BOOT_TIMEOUT_MS - 1);
    expect(stalled()).toBe(false);
    await wait(1);
    expect(stalled()).toBe(true);
  });

  it('goes back from the hang to the splash when an update starts late', async () => {
    await wait(BOOT_TIMEOUT_MS);
    expect(stalled()).toBe(true);
    await update(0);
    expect(stalled()).toBe(false);
    expect(host.textContent).toContain('Updating your notes database… 0%');
  });
});

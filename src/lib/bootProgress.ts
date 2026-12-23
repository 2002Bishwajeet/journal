/**
 * Boot progress store for the splash screen's linear progress bar.
 *
 * Phases are real boot milestones, each mapped to a cumulative percentage.
 * Progress is monotonic — a phase reported late (or twice) never moves the
 * bar backwards. The splash never reaches 100% via a phase: the app UI
 * replacing the splash IS the completion signal.
 */
import type { ReloadReason } from '@/lib/reloadReason';
import { isPublicSharePath } from '@/lib/sharePath';
import { BOOT_STARTS_KEY, readJson, writeJson } from '@/lib/storage';

export type BootPhase = 'react' | 'db-start' | 'db-worker' | 'db-ready';

// Weights reflect real cost: PGlite's WASM fetch/compile (db-worker) is the
// long pole of a cold boot; schema init and first data emit are quick.
export const PHASE_PROGRESS: Record<BootPhase, number> = {
    react: 10,
    'db-start': 25,
    'db-worker': 65,
    'db-ready': 85,
};

let progress = 0;
let openProgress: OpenProgress | null = null;
let bootError: Error | null = null;
let bootFailures = 0;
const listeners = new Set<() => void>();

/** How far an encrypted database's open has got, and when it began (#1365). */
export interface OpenProgress {
    startedAt: number;
    percent: number;
}

/** The splash shows the open's progress only past this, so a fast open doesn't flash it. */
export const OPEN_PROGRESS_DELAY_MS = 300;

/** pglite-cipher's blocks read as a whole percent; a store with no blocks counts as done. */
export function openPercent(done: number, total: number): number {
    if (total <= 0) return 100;
    return Math.min(100, Math.max(0, Math.round((done / total) * 100)));
}

/** An encrypted open begins: its progress starts at 0 and its delay clock starts now. */
export function startOpenProgress(): void {
    openProgress = { startedAt: Date.now(), percent: 0 };
    listeners.forEach((listener) => listener());
}

/** Monotonic like the boot bar. Ignored unless an open has begun. */
export function reportOpenProgress(done: number, total: number): void {
    if (!openProgress) return;
    const percent = openPercent(done, total);
    if (percent <= openProgress.percent) return;
    openProgress = { ...openProgress, percent };
    listeners.forEach((listener) => listener());
}

/** The open is over: the splash stops showing it, whatever the delay says. */
export function finishOpenProgress(): void {
    if (!openProgress) return;
    openProgress = null;
    listeners.forEach((listener) => listener());
}

export function getOpenProgress(): OpenProgress | null {
    return openProgress;
}

let databaseUpdate: number | null = null;

/** The percent of a move to a new database engine (#1731) that is done, or null once it is over. */
export function reportDatabaseUpdate(percent: number | null): void {
    if (percent === databaseUpdate) return;
    databaseUpdate = percent;
    listeners.forEach((listener) => listener());
}

export function getDatabaseUpdate(): number | null {
    return databaseUpdate;
}

/** One page load that was on its way into the app, as Settings → Diagnostics lists it (#1655). */
export interface BootStart {
    /** When the page began to load. */
    at: number;
    /** `open` is a fresh start; `reload` a reload that no code recorded a reason for. */
    why: 'open' | 'reload' | ReloadReason;
    /** Each step reached and its milliseconds since `at`. `ui` is the app being usable. */
    steps: [string, number][];
}

const MAX_BOOT_STARTS = 10;
// Pages that never show the app would be listed as starts that never finished.
const NO_APP_PATH = /^\/(welcome|auth|capture|voice|share-target|save-shared|open-shared)(\/|$)/;

/** This page's start: undefined before its first step, null when it isn't recorded. */
let bootStart: BootStart | null | undefined;
let reloadedBecause: ReloadReason | undefined;

export function readBootStarts(): BootStart[] {
    const starts = readJson<BootStart[]>(BOOT_STARTS_KEY);
    return Array.isArray(starts) ? starts : [];
}

function newBootStart(): BootStart | null {
    if (typeof window === 'undefined') return null;
    const { pathname } = window.location;
    if (isPublicSharePath(pathname) || NO_APP_PATH.test(pathname)) return null;
    const navigation = performance.getEntriesByType('navigation')[0] as PerformanceNavigationTiming | undefined;
    return {
        at: Math.round(performance.timeOrigin),
        why: reloadedBecause ?? (navigation?.type === 'reload' ? 'reload' : 'open'),
        steps: [],
    };
}

// localStorage, so a start that hangs is already on disk and no database write delays the app.
function saveBootStart(start: BootStart, isNew: boolean): void {
    const starts = readBootStarts();
    const index = starts.findIndex((other) => other.at === start.at);
    // Gone since it was first saved: sign-out cleared the list, so leave it cleared.
    if (index < 0 && !isNew) return;
    if (index < 0) starts.push(start);
    else starts[index] = start;
    writeJson(BOOT_STARTS_KEY, starts.slice(-MAX_BOOT_STARTS));
}

function recordBootStep(step: string, time: number): void {
    const isNew = bootStart === undefined;
    if (isNew) bootStart = newBootStart();
    if (!bootStart || bootStart.steps.some(([name]) => name === step)) return;
    bootStart.steps.push([step, Math.round(time)]);
    saveBootStart(bootStart, isNew);
}

/** Why this page was reloaded. The native app says so only after the page has started. */
export function noteReloadReason(reason: ReloadReason): void {
    reloadedBecause = reason;
    if (!bootStart) return;
    bootStart.why = reason;
    saveBootStart(bootStart, false);
}

/** This page shows the sign-in instead of the app, so it is not a start to list. */
export function dropBootStart(): void {
    if (bootStart) writeJson(BOOT_STARTS_KEY, readBootStarts().filter((start) => start.at !== bootStart?.at));
    bootStart = null;
}

/**
 * A boot timing mark, `journal-boot:<step>` in `performance.getEntriesByType('mark')`,
 * which the iOS Safari check reads to find the step a stuck boot stalls on (#806).
 * `startTime` places a step timed elsewhere (the database worker) on this page's clock.
 */
export function markBoot(step: string, startTime?: number): void {
    performance.mark(`journal-boot:${step}`, startTime === undefined ? undefined : { startTime });
    recordBootStep(step, startTime ?? performance.now());
}

export function reportBootPhase(phase: BootPhase): void {
    markBoot(phase);
    const next = PHASE_PROGRESS[phase];
    if (next <= progress) return;
    progress = next;
    listeners.forEach((listener) => listener());
}

export function getBootProgress(): number {
    return progress;
}

/**
 * The database could not be opened, so the app has no local store to run on.
 * Set instead of booting an empty database, which would let the user write into
 * a journal that is about to be replaced by their migrated data.
 */
export function reportBootError(error: Error): void {
    bootError = error;
    bootFailures += 1;
    listeners.forEach((listener) => listener());
}

/** Failed boot attempts this session — a repeat failure is unlikely to be transient. */
export function getBootFailureCount(): number {
    return bootFailures;
}

export function clearBootError(): void {
    bootFailures = 0;
    if (!bootError) return;
    bootError = null;
    listeners.forEach((listener) => listener());
}

export function getBootError(): Error | null {
    return bootError;
}

/** Subscribe to progress changes; returns an unsubscribe function. */
export function subscribeBootProgress(listener: () => void): () => void {
    listeners.add(listener);
    return () => listeners.delete(listener);
}

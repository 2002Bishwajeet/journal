import { RESUME_STATE_KEY, readJson, removeKey, writeJson } from '@/lib/storage';

/**
 * Puts a reloaded page back where it was (#1187). iOS and macOS (#1368) kill a backgrounded
 * web view's content process to free memory, and the native app
 * (src-tauri/src/webview_recovery.rs) or iOS Safari then loads the page's URL again, so the route and the open note come
 * back by themselves, and the note's text is already safe (Yjs updates in PGlite, plus
 * the synchronous copy in unsavedEdits.ts). What the new load loses is the note's scroll
 * position, so it is saved whenever the page is hidden and put back when the same URL
 * loads again, once the note is tall enough. When iOS ends the whole app instead, the
 * next launch loads `/` and session restore (useSessionPersistence) moves on to the last
 * note; the scroll position is put back there too. In localStorage: sessionStorage
 * doesn't survive the content process on iOS.
 *
 * `window.__JOURNAL_RESTORED__` tells the native app the page is back, so it can take
 * away the snapshot it covers the reload or the launch (#1654) with.
 */
const RESTORE_TIMEOUT_MS = 8000;

/** Sent on `window` when `__JOURNAL_RESTORED__` turns true or `launchedElsewhere()` changes. */
export const RESTORED_EVENT = 'journal:restored';

interface ResumeState {
    path: string;
    /** The open note's scroll offset; null when no note was open. */
    scrollTop: number | null;
}

declare global {
    interface Window {
        /**
         * True once the page is back where it was. False on a launch that takes longer than
         * RESTORE_TIMEOUT_MS: the page is up, and still on its way there.
         */
        __JOURNAL_RESTORED__?: boolean;
    }
}

// Set on logout, so the pagehide of logout's own reload cannot save the state again.
let discarded = false;

/** Desktop keeps every open tab's note mounted; only the shown one has a height. */
function visibleNoteScroller(): HTMLElement | null {
    const scrollers = document.querySelectorAll<HTMLElement>('[data-note-scroller]');
    return Array.from(scrollers).find((el) => el.clientHeight > 0) ?? null;
}

function currentPath(): string {
    return location.pathname + location.search;
}

export function saveResumeState(): void {
    if (discarded) return;
    const state: ResumeState = { path: currentPath(), scrollTop: visibleNoteScroller()?.scrollTop ?? null };
    writeJson(RESUME_STATE_KEY, state);
}

/** Logout: delete the saved state and stop saving it in this page. */
export function discardResumeState(): void {
    discarded = true;
    removeKey(RESUME_STATE_KEY);
}

/** A new launch, which session restore moves from `/` to the last note: its own conditions. */
function isLaunch(): boolean {
    const [load] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    return location.pathname === '/' && !location.search && (!load || load.type === 'navigate');
}

let sessionRestored = false;

/** Session restore has moved a launch off `/`, or had nothing to go back to. */
export function sessionRestoreDone(): void {
    sessionRestored = true;
}

let elsewhere = false;

/** This launch goes to another screen than the last one (a link, a notification), and isn't there yet. */
export function launchedElsewhere(): boolean {
    return elsewhere;
}

/** The app has replaced the splash (index.html's first frame, then SplashScreen). */
function appRendered(): boolean {
    const root = document.getElementById('root');
    return !!root?.firstElementChild && !root.querySelector('[data-splash]');
}

/**
 * Saves the scroll position whenever the page is hidden or loses the focus. After a load
 * of the URL it was saved on, or a launch that session restore takes there, scrolls the
 * note back once it has rendered, then sets `window.__JOURNAL_RESTORED__`. Any other
 * route leaves the scroll alone. A reload gives up waiting after RESTORE_TIMEOUT_MS. A launch
 * waits for the database and the note to load, and only then gives up on one that isn't there
 * (locked or deleted elsewhere) or is too short now.
 */
export function installResumeRestore(): void {
    // pagehide too: iOS can unload a page without a visibilitychange.
    document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'hidden') saveResumeState();
    });
    window.addEventListener('pagehide', saveResumeState);
    // blur too: macOS can kill the page of a window that lost the focus but is still shown.
    window.addEventListener('blur', saveResumeState);

    const saved = readJson<Partial<ResumeState>>(RESUME_STATE_KEY);
    const savedTop = typeof saved?.scrollTop === 'number' ? saved.scrollTop : null;
    const launch = isLaunch();
    sessionRestored = false;
    elsewhere = false;
    // macOS loads the page again behind a hidden window, where no frame runs: the time
    // starts once the page is shown.
    let shownAt: number | null = null;
    let renderedAt: number | null = null;
    const timedOut = (since: number | null) => since !== null && Date.now() - since >= RESTORE_TIMEOUT_MS;
    const step = () => {
        const path = currentPath();
        // Session restore's first move off `/` decides; a later navigation never scrolls.
        const waiting = launch && !sessionRestored && path === '/';
        const target = !waiting && path === saved?.path ? savedTop : null;
        if (!elsewhere && launch && path !== '/' && path !== saved?.path) {
            elsewhere = true;
            window.dispatchEvent(new Event(RESTORED_EVENT));
        }
        const scroller = visibleNoteScroller();
        const rendered = appRendered() && !waiting && !scroller?.querySelector('[data-note-loading]');
        const ready = rendered
            && (target === null || (!!scroller && scroller.scrollHeight - scroller.clientHeight >= target));
        if (document.visibilityState === 'visible') shownAt ??= Date.now();
        renderedAt = rendered ? (renderedAt ?? Date.now()) : null;
        if (!ready && !timedOut(launch ? renderedAt : shownAt)) {
            if (timedOut(shownAt)) window.__JOURNAL_RESTORED__ = false;
            requestAnimationFrame(step);
            return;
        }
        if (scroller && target !== null) scroller.scrollTop = target;
        elsewhere = false;
        window.__JOURNAL_RESTORED__ = true;
        window.dispatchEvent(new Event(RESTORED_EVENT));
    };
    step();
}

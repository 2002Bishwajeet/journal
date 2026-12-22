// @vitest-environment happy-dom
/**
 * iOS shows a picture of the last screen while the app starts again (#1654,
 * src-tauri/src/last_screen.rs). The page tells it whether the screen may be kept: `keep: false`
 * deletes the picture and takes it off the screen at once.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createElement, act } from 'react';
import { createRoot, type Root } from 'react-dom/client';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

// confirm_owner: null is a confirmed owner.
vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn(async () => null) }));
vi.mock('@/lib/db/queries', () => ({
    getSearchIndexEntry: vi.fn(async () => ({ title: 'Diary', metadata: { locked: true } })),
    updateSearchIndexMetadata: vi.fn(),
    updateSyncStatus: vi.fn(),
}));

const invoke = vi.fn<(command: string, args: object) => Promise<unknown>>(async () => null);
const told = () => invoke.mock.calls.map(([command, args]) => {
    expect(command).toBe('plugin:journal-last-screen|keep');
    return (args as { keep: boolean }).keep;
});

/** Signed in, no app lock, no note unlocked: the screen may be kept. */
async function watch({ restored = true } = {}) {
    vi.resetModules();
    localStorage.setItem('APSS', 'shared-secret');
    if (restored) window.__JOURNAL_RESTORED__ = true;
    const lastScreen = await import('@/lib/native/lastScreen');
    lastScreen.watchLastScreen();
    return lastScreen;
}

let root: Root | undefined;
async function render(element: Parameters<Root['render']>[0]) {
    const host = document.createElement('div');
    root = createRoot(host);
    await act(async () => root!.render(element));
    return host;
}

beforeEach(() => {
    localStorage.clear();
    invoke.mockClear();
    window.__JOURNAL_NATIVE__ = { platform: 'ios' };
    window.__TAURI_INTERNALS__ = { invoke };
    delete window.__JOURNAL_RESTORED__;
});

afterEach(async () => {
    await act(async () => root?.unmount());
    root = undefined;
    delete window.__JOURNAL_NATIVE__;
    delete window.__TAURI_INTERNALS__;
    vi.restoreAllMocks();
});

describe('the rules for keeping the last screen', () => {
    const FINE = { signedIn: true, appLockOn: false, notesVisible: true, lockedNoteOpen: false, bootFailed: false, elsewhere: false };

    it('keeps it when nothing forbids it', async () => {
        const { mayKeepScreen } = await import('@/lib/native/lastScreen');
        expect(mayKeepScreen(FINE)).toBe(true);
    });

    it.each([
        ['nobody is signed in', { signedIn: false }],
        ['the app lock is on', { appLockOn: true }],
        ['notes are hidden outside the app', { notesVisible: false }],
        ['a locked note is open', { lockedNoteOpen: true }],
        ['the boot failed', { bootFailed: true }],
        ['the launch goes to another screen', { elsewhere: true }],
    ])('never when %s', async (_, fact) => {
        const { mayKeepScreen } = await import('@/lib/native/lastScreen');
        expect(mayKeepScreen({ ...FINE, ...fact })).toBe(false);
    });
});

describe('what the page tells iOS', () => {
    it('allows it only once the page is back where it was, and says nothing before, so the picture stays', async () => {
        await watch({ restored: false });
        expect(told()).toEqual([]);

        const { RESTORED_EVENT } = await import('@/lib/resumeRestore');
        window.__JOURNAL_RESTORED__ = true;
        window.dispatchEvent(new Event(RESTORED_EVENT));
        expect(told()).toEqual([true]);
    });

    it('takes it away while a launch goes to another screen, and allows a new one once that is shown', async () => {
        const frames: FrameRequestCallback[] = [];
        vi.spyOn(window, 'requestAnimationFrame').mockImplementation((frame) => frames.push(frame));
        const nextFrame = () => frames.splice(0).forEach((frame) => frame(0));
        document.body.innerHTML = '<div id="root"><div data-splash></div></div>';
        history.replaceState(null, '', '/');
        await watch({ restored: false });
        (await import('@/lib/resumeRestore')).installResumeRestore();
        nextFrame();
        expect(told()).toEqual([]);

        history.replaceState(null, '', '/today');
        nextFrame();
        expect(told()).toEqual([false]);

        document.querySelector('[data-splash]')!.replaceWith(document.createElement('main'));
        nextFrame();
        expect(told()).toEqual([false, true]);
        history.replaceState(null, '', '/');
        document.body.innerHTML = '';
    });

    it('forbids it at once on a signed-out launch', async () => {
        vi.resetModules();
        (await import('@/lib/native/lastScreen')).watchLastScreen();
        expect(told()).toEqual([false]);
    });

    it('forbids it while a locked note is open, until it locks again', async () => {
        await watch();
        const { unlockNote, relockNotes } = await import('@/lib/noteLock');
        await unlockNote({ docId: 'note-1', metadata: { folderId: 'folder-1' } }, false);
        expect(told()).toEqual([true, false]);
        relockNotes();
        expect(told()).toEqual([true, false, true]);
    });

    it('allows it again once the lock of the opened note is removed (#1670)', async () => {
        await watch();
        const { unlockNote, setNoteLocked } = await import('@/lib/noteLock');
        await unlockNote({ docId: 'note-1', metadata: { folderId: 'folder-1' } }, false);
        await setNoteLocked('note-1', false);
        expect(told()).toEqual([true, false, true]);
    });

    it('forbids it once the app lock is turned on, also with notes shown outside the app', async () => {
        await watch();
        const { setShowNotesOutsideApp } = await import('@/lib/native/bridge');
        setShowNotesOutsideApp(true);
        const { setAppLock } = await import('@/lib/appLock');
        await setAppLock(true);
        expect(told()).toEqual([true, false]);
    });

    it('forbids it once notes are hidden outside the app', async () => {
        await watch();
        const { setShowNotesOutsideApp } = await import('@/lib/native/bridge');
        setShowNotesOutsideApp(false);
        expect(told()).toEqual([true, false]);
    });

    it('forbids it for good on sign-out, before the sign-in is deleted', async () => {
        const { forgetLastScreen } = await watch();
        forgetLastScreen();
        const { setShowNotesOutsideApp } = await import('@/lib/native/bridge');
        setShowNotesOutsideApp(true);
        expect(localStorage.getItem('APSS')).not.toBeNull();
        expect(told()).toEqual([true, false]);
    });

    it('says it again after a message that did not arrive', async () => {
        const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
        await watch();
        const { setShowNotesOutsideApp } = await import('@/lib/native/bridge');
        invoke.mockRejectedValueOnce('no such command');
        setShowNotesOutsideApp(false);
        await vi.waitFor(() => expect(warn).toHaveBeenCalled());
        setShowNotesOutsideApp(false);
        expect(told()).toEqual([true, false, false]);
    });
});

describe('an error screen is never hidden', () => {
    it('the boot error screen removes the cover while the page is still loading', async () => {
        await watch({ restored: false });
        const { BootErrorScreen } = await import('@/components/layout/SplashScreen');
        const host = await render(createElement(BootErrorScreen));
        expect(told()).toEqual([]);

        const { reportBootError } = await import('@/lib/bootProgress');
        await act(async () => reportBootError(new Error('the database is gone')));
        expect(host.querySelector('[role="alert"]')?.textContent).toContain('the database is gone');
        expect(told()).toEqual([false]);
        expect(window.__JOURNAL_RESTORED__).toBeUndefined();
    });

    it('the boot error screen removes the cover when it came before the page could say anything', async () => {
        vi.resetModules();
        const { reportBootError } = await import('@/lib/bootProgress');
        reportBootError(new Error('the keychain is locked'));
        (await import('@/lib/native/lastScreen')).watchLastScreen();
        expect(told()).toEqual([false]);
    });

    it('the crash screen of the whole app removes the cover, that of one pane does not', async () => {
        await watch();
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const { ErrorBoundary } = await import('@/components/ErrorBoundary');
        const Broken = () => { throw new Error('broken'); };
        const pane = await render(createElement(ErrorBoundary, { fallback: 'This pane failed' }, createElement(Broken)));
        expect(pane.textContent).toBe('This pane failed');
        await act(async () => root!.unmount());

        const app = await render(createElement(ErrorBoundary, null, createElement(Broken)));
        expect(app.textContent).toContain('Something went wrong');
        await vi.waitFor(() => expect(told()).toEqual([true, false]));
    });
});

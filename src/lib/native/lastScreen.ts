import { STORAGE_KEY_SHARED_SECRET } from '@/lib/homebase/config';
import { getBootError, subscribeBootProgress } from '@/lib/bootProgress';
import { anyNoteOpen, subscribeNoteLocks } from '@/lib/noteLock';
import { RESTORED_EVENT, launchedElsewhere } from '@/lib/resumeRestore';
import { appLockOn, notesVisibleOutsideApp, subscribeNotesVisibility } from './bridge';

/**
 * iOS keeps a picture of the last screen for the next launch and shows it until the page is back
 * (#1654, src-tauri/src/last_screen.rs). Only the page knows most of what forbids that, so it
 * tells iOS on every change: `keep: false` deletes the picture and takes it off the screen. iOS
 * keeps nothing until the page allows it, which a new page load has to do again.
 */
export interface ScreenFacts {
    signedIn: boolean;
    appLockOn: boolean;
    /** `notesVisibleOutsideApp()`. */
    notesVisible: boolean;
    /** A locked note or folder was unlocked, so its text may be on the screen or in a list. */
    lockedNoteOpen: boolean;
    bootFailed: boolean;
    /** `launchedElsewhere()`: the picture on the screen no longer fits. */
    elsewhere: boolean;
}

export function mayKeepScreen(facts: ScreenFacts): boolean {
    return facts.signedIn && !facts.appLockOn && facts.notesVisible && !facts.lockedNoteOpen && !facts.bootFailed
        && !facts.elsewhere;
}

/** Set by a sign-out or a crash, for the rest of this page. */
let forgotten = false;
let told: boolean | null = null;

function tell(): void {
    const keep = !forgotten && mayKeepScreen({
        signedIn: localStorage.getItem(STORAGE_KEY_SHARED_SECRET) !== null,
        appLockOn: appLockOn(),
        notesVisible: notesVisibleOutsideApp(),
        lockedNoteOpen: anyNoteOpen(),
        bootFailed: getBootError() !== null,
        elsewhere: launchedElsewhere(),
    });
    // Until the page is back, a new picture would show the loading screen.
    if (keep === told || (keep && window.__JOURNAL_RESTORED__ !== true)) return;
    told = keep;
    // Not `@tauri-apps/api`, which loads late: a sign-out has to delete the picture first.
    const { __TAURI_INTERNALS__: tauri } = window as { __TAURI_INTERNALS__?: { invoke(command: string, args: object): Promise<unknown> } };
    tauri?.invoke('plugin:journal-last-screen|keep', { keep }).catch((err: unknown) => {
        told = null;
        console.warn('[lastScreen] Could not tell iOS whether to keep the last screen:', err);
    });
}

/** iOS app only, once the sign-in is read (nativeBoot.ts). */
export function watchLastScreen(): void {
    subscribeBootProgress(tell);
    subscribeNoteLocks(tell);
    subscribeNotesVisibility(tell);
    window.addEventListener(RESTORED_EVENT, tell);
    tell();
}

/** Sign-out, or a crash of the whole app: the picture goes now, and this page allows no other. */
export function forgetLastScreen(): void {
    forgotten = true;
    tell();
}

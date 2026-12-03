// `@premium` when the private native/ submodule isn't checked out (the public build,
// and the PWA). Keep its exports in step with native/web/index.ts.
import type { ReactNode } from 'react';

export const hasPremium = false;

export function listenTrayNewNote(onNewNote: () => void): Promise<() => void> {
    void onNewNote;
    return Promise.resolve(() => {});
}

/** Sent by the tray menu's "Voice note" and the voice shortcut (#1258). Returns the unlisten function. */
export function listenTrayVoice(onVoice: () => void): Promise<() => void> {
    void onVoice;
    return Promise.resolve(() => {});
}

export function getLaunchAtLogin(): Promise<boolean> {
    return Promise.resolve(false);
}

export function setLaunchAtLogin(on: boolean): Promise<void> {
    void on;
    return Promise.resolve();
}

export function quitApp(): Promise<void> {
    return Promise.resolve();
}

/** Desktop only: shows an OS notification. Resolves false when it could not be shown. */
export function notifyDesktop(title: string, body: string): Promise<boolean> {
    void title;
    void body;
    return Promise.resolve(false);
}

/** One-way copy of every note as a .md file into a folder the user picks (#1015). Desktop only. */
export interface NotesMirror {
    /** The folder the notes are mirrored into, or null while the mirror is off. */
    root(): Promise<string | null>;
    /** Asks for a folder and starts mirroring into it; null if the user cancels. */
    choose(identity: string): Promise<string | null>;
    /** Stops mirroring. The files stay where they are. */
    disable(): Promise<void>;
    openFolder(): Promise<void>;
    /** Starts the background mirror when it is on. Returns a function that stops it. */
    start(identity: string): () => void;
}

export const notesMirror: NotesMirror | null = null;

// License key, trial, paywall and Settings → Purchase (#301, #1177): the public build has none.
export function LicenseGate(props: { onSignOut: () => void }): ReactNode {
    void props;
    return null;
}

export function TrialChip(): ReactNode {
    return null;
}

export function LicenseSection(props: { close: () => void }): ReactNode {
    void props;
    return null;
}

/** The sign-in page's trial line (#1282): store builds only. */
export function WelcomeTrial(): ReactNode {
    return null;
}

/** Opens the paywall over the read-only app (#1176). */
export function openPaywall(): void {}

export function RenewForUpdate(props: { feature: string; children: ReactNode }): ReactNode {
    return props.children;
}

/** What the desktop quick-capture hotkey reports (native/rust/capture.rs). */
export interface QuickCaptureState {
    /** The accelerator the hotkey is set to, e.g. `CmdOrCtrl+Shift+J`. */
    shortcut: string;
    /** `XDG_SESSION_TYPE` on Linux ("wayland" has no global shortcuts), else an empty string. */
    session: string;
    /** Why the shortcut isn't registered right now (the OS refused it), if it isn't. */
    error: string | null;
    /** The voice-note shortcut (#1258); null while it is unset, which is the default. */
    voiceShortcut: string | null;
    /** Why the voice-note shortcut isn't registered, if it isn't. */
    voiceError: string | null;
}

/** The global hotkey and its capture window (#1014). Desktop only. */
export interface QuickCapture {
    state(): Promise<QuickCaptureState>;
    /** Registers a new accelerator and keeps it. Rejects with a message when the OS refuses it. */
    setShortcut(shortcut: string): Promise<QuickCaptureState>;
    /** Hides the capture window (Esc, or after a save). */
    hide(): Promise<void>;
    /** Sets or, with null, clears the voice-note shortcut (#1258). Rejects with a message when the OS refuses it. */
    setVoiceShortcut(shortcut: string | null): Promise<QuickCaptureState>;
    /** Hides the capture window and brings the main window forward on the voice-note screen (#1258). */
    openVoice(): Promise<void>;
}

export const quickCapture: QuickCapture | null = null;

/** One recogniser segment of a voice note: its text and where it starts and ends, in seconds. */
export interface VoiceSegment {
    text: string;
    start: number;
    end: number;
}

/** `note` (default), `journal` (prose), `outline` (headings and bullets), `transcript` (cleanup only). */
export type VoiceNoteStyle = 'note' | 'journal' | 'outline' | 'transcript';

/** The model runtime a voice note is formatted with: one JSON answer under `schema` per call. */
export interface VoiceFormatterEngine {
    generate(
        messages: { role: 'system' | 'user'; content: string }[],
        schema: Readonly<Record<string, unknown>>,
        signal?: AbortSignal,
        options?: { temperature?: number },
    ): Promise<string>;
}

/** Where a voice note is saved (#1258): the folder (and tag) the user was in, like a typed new note. */
export interface VoiceTarget {
    folderId: string;
    tags: string[];
}

/**
 * The router state an in-app entry point opens the capture screen with (#1258): the mic buttons,
 * the tray and the hotkey, which only the user can fire. Only `start: true` records at once. A link
 * from outside the app can't set router state, so it opens the screen ready and waits for a tap.
 */
export interface VoiceEntry extends VoiceTarget {
    start: boolean;
}

/** Voice notes (#1248): a speech transcript as a formatted note (native/web/voice). Native only. */
export interface VoiceNotes {
    /** Whether a speech engine on this device can hear (#1258): the entry points show only when it can. */
    speechAvailable(): Promise<boolean>;
    formatTranscript(
        segments: Iterable<VoiceSegment> | AsyncIterable<VoiceSegment>,
        style: VoiceNoteStyle,
        engine: VoiceFormatterEngine,
        onProgress?: (formatted: number) => void,
        options?: { recordedAt?: Date; signal?: AbortSignal; allowTables?: boolean },
    ): Promise<{ title: string; markdown: string; usedFallback: number[] }>;
}

export const voiceNotes: VoiceNotes | null = null;

// Voice notes UI (#1250): the /voice capture screen, the review bar on a voice note, the
// "Finish your voice note" offer after a crash, and Settings → Voice notes. Native only.
export function VoiceCapture(): ReactNode {
    return null;
}

export function VoiceReviewBar(props: { noteId: string }): ReactNode {
    void props;
    return null;
}

export function VoiceDraftOffer(): ReactNode {
    return null;
}

export function VoiceNotesSection(): ReactNode {
    return null;
}

/** What can unlock the native app (#1173). */
export type EntitlementSource = 'appStore' | 'play' | 'licenseKey' | 'owner';

export type EntitlementStatus = 'unlocked' | 'trial' | 'trial-not-started' | 'locked' | 'offline-expired';

/** Whether this app may be used to write, and why. The public build is always unlocked. */
export interface Entitlement {
    /** Undefined while the native app reads its sources (canEdit stays true meanwhile). */
    status: EntitlementStatus | undefined;
    /** True while unlocked or in the trial. */
    canEdit: boolean;
    unlockedBy?: EntitlementSource;
    trialEndsAt?: string;
    /** Set only when a license key unlocks: its year of updates ends here. */
    updatesUntil?: string;
    /** Set only when a lifetime license key unlocks: every update included, no `updatesUntil`. */
    lifetime?: boolean;
    /** A source couldn't be read (after retries): status is 'locked' and canEdit false, not loading. `refresh` tries again. */
    isError?: boolean;
    /** Reads every source again. */
    refresh(): Promise<void>;
}

const UNLOCKED: Entitlement = { status: 'unlocked', canEdit: true, refresh: () => Promise.resolve() };

export function useEntitlement(): Entitlement {
    return UNLOCKED;
}

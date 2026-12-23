import { tryJsonParse } from '@/lib/utils';

// Device-local UI state, so it lives in localStorage rather than PGlite: an
// app_state write costs a full IndexedDB flush, and it was queued ahead of the
// note's content read on every tab open and every navigation.
//
// The keys live here rather than in the hooks that own them so logout can clear
// them without importing those hooks — and with them, PGlite.
export const TABS_STORAGE_KEY = 'journal-open-tabs';
export const SESSION_STORAGE_KEY = 'journal-session-state';
/** The URL and note scroll offset a page iOS loads again goes back to (#1187, resumeRestore.ts). */
export const RESUME_STATE_KEY = 'journal-resume-state';
/** Why the page last reloaded by itself, for the boot after it (#1368, reloadReason.ts). */
export const LAST_RELOAD_KEY = 'journal-last-reload';
/** The last starts and the time of each boot step, for Diagnostics (#1655, bootProgress.ts). */
export const BOOT_STARTS_KEY = 'journal-boot-starts';
/** The diagnostic line of the last time the database stopped responding (#1467, db/dbHealth.ts). */
export const DB_HANG_KEY = 'journal-db-hang';
/** The signed-in identity's last public photo, for the next launch and offline (#1653, useOwnerPhoto.ts). */
export const OWNER_PHOTO_KEY = 'journal-owner-photo';
/** The signed-in identity's last public name, kept like the photo (#1728). */
export const OWNER_NAME_KEY = 'journal-owner-name';
export const RECENT_EMOJIS_KEY = 'journal-recent-emojis';
export const RECENT_NOTES_KEY = 'journal-recent-notes';
export const RECENT_SEARCHES_KEY = 'journal-recent-searches';
export const SIDEBAR_COLLAPSE_KEY = 'journal-sidebar-collapse';
export const AI_SETTINGS_KEY = 'journal-ai-settings';
export const LEGACY_WEBLLM_ENABLED_KEY = 'webllm-enabled';
/** Set once Apple's on-device model became this device's writing-help default (#1266). */
export const AI_APPLE_DEFAULT_KEY = 'journal-ai-apple-default';
export const SW_RELOAD_COUNT_KEY = 'sw_safety_reload_count';
/** Whether this device lets the browser's AI agent use Journal through WebMCP (#705). */
export const WEBMCP_ENABLED_KEY = 'journal-webmcp-enabled';
/** The identity that already saw the share dialog's Read-only message on this device (#730). */
export const READ_ONLY_SHARE_NOTICE_KEY = 'journal-read-only-share-notice';
/** Per identity: the missing-permission set that identity chose "Not now" for. */
export const PERMISSION_PROMPT_DISMISSED_KEY = 'journal-permission-prompt-dismissed';
/** The identity that sent the owner to the extend-permissions page to fix the journal drive (#870). */
export const SHARE_DRIVE_FIX_ATTEMPT_KEY = 'journal-share-drive-fix-attempt';
/** Set once an identity signed in on this device. Sign-out keeps it (#1282, src/lib/firstRun.ts). */
export const SIGNED_IN_BEFORE_KEY = 'journal-signed-in-before';
/** Set once the private-notes banner got "Not now" on this device; Settings still offers it (#1539). */
export const ZK_BANNER_DISMISSED_KEY = 'journal-zk-banner-dismissed';

/** Reads JSON, yielding null when there is nothing stored or storage throws (private browsing). */
export function readJson<T>(key: string): T | null {
    try {
        const raw = localStorage.getItem(key);
        // tryJsonParse yields {} for unparseable data; callers decide what that means.
        return raw ? tryJsonParse<T>(raw) : null;
    } catch {
        return null;
    }
}

export function writeJson(key: string, value: unknown): void {
    try {
        localStorage.setItem(key, JSON.stringify(value));
    } catch (error) {
        console.error(`Failed to save ${key}:`, error);
    }
}

/** Reads a raw string, yielding null when there is nothing stored or storage throws (private browsing). */
export function readString(key: string): string | null {
    try {
        return localStorage.getItem(key);
    } catch {
        return null;
    }
}

export function writeString(key: string, value: string): void {
    try {
        localStorage.setItem(key, value);
    } catch (error) {
        console.error(`Failed to save ${key}:`, error);
    }
}

export function removeKey(key: string): void {
    try {
        localStorage.removeItem(key);
    } catch (error) {
        console.error(`Failed to remove ${key}:`, error);
    }
}

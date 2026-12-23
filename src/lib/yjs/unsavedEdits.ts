import { base64ToUint8Array, uint8ArrayToBase64 } from '@/lib/utils';
import { readString, removeKey, writeString } from '@/lib/storage';
import { usesEncryptedDatabase } from '@/lib/db/databaseKey';

/**
 * A synchronous copy of a note's local edits, written when the page is hidden or
 * unloaded (#873). An edit's PGlite write is asynchronous, and with relaxed durability
 * its IndexedDB flush finishes after the COMMIT, so iOS Safari can unload the page (or
 * #806's back/forward-cache shutdown can stop the worker) before the edit reaches disk.
 * localStorage is written before the page goes away; the next load of the note applies
 * the copy, which persists whatever never made it. Copies of other notes are pruned when
 * a note loads (see PGliteProvider.pruneUnsavedEdits).
 */
const KEY_PREFIX = 'journal-unsaved-edits:';
/** The same for a note's title (#1691), which is a database column and not part of the document. */
const TITLE_PREFIX = 'journal-unsaved-title:';
/** A copy the native app sealed with its database's keychain key (#1429, sealed.ts). */
const SEALED_PREFIX = 'sealed:';

// Set on logout, so the pagehide of logout's own reload cannot write a note back.
let discarded = false;

/**
 * Each note's latest save or removal. A seal that finishes after a newer one started (or
 * after the copy was removed) writes nothing.
 */
const generations = new Map<string, number>();
const nextGeneration = (key: string) => {
    const generation = (generations.get(key) ?? 0) + 1;
    generations.set(key, generation);
    return generation;
};

/**
 * The native app seals the copy, which takes a moment: it lands when the app goes to the
 * background (visibilitychange), and a closing desktop window waits for it (closeFlush.ts).
 * Resolves once the copy is written, or wasn't (logged).
 */
export function saveUnsavedEdits(docId: string, update: Uint8Array): Promise<void> {
    return saveCopy(KEY_PREFIX + docId, update);
}

async function saveCopy(key: string, update: Uint8Array): Promise<void> {
    if (discarded) return;
    if (!usesEncryptedDatabase()) {
        writeString(key, uint8ArrayToBase64(update));
        return;
    }
    const generation = nextGeneration(key);
    try {
        const { seal } = await import('@/lib/db/sealed');
        const sealed = await seal(update as Uint8Array<ArrayBuffer>, key);
        if (!discarded && generations.get(key) === generation) writeString(key, SEALED_PREFIX + uint8ArrayToBase64(sealed));
    } catch (err) {
        console.warn('[unsavedEdits] Could not seal the unload copy:', err);
    }
}

/** The native app: seals the plaintext copies an older build left (#1429), once the database's key is in. */
export async function sealPlaintextCopies(): Promise<void> {
    await Promise.all(copyKeys().map((key) => {
        const stored = readString(key);
        return stored && !stored.startsWith(SEALED_PREFIX) ? saveCopy(key, base64ToUint8Array(stored)) : undefined;
    }));
}

/** Android, once encryption is off (#1435): the sealed copies, whose key goes with the encrypted store. */
export function removeSealedCopies(): void {
    for (const key of copyKeys()) {
        if (readString(key)?.startsWith(SEALED_PREFIX)) removeKey(key);
    }
}

/** Null too for a sealed copy the store key can't open (the app is locked). */
export function readUnsavedEdits(docId: string): Promise<Uint8Array | null> {
    return readCopy(KEY_PREFIX + docId);
}

async function readCopy(key: string): Promise<Uint8Array | null> {
    const stored = readString(key);
    if (!stored) return null;
    if (!stored.startsWith(SEALED_PREFIX)) return base64ToUint8Array(stored);
    const { unseal } = await import('@/lib/db/sealed');
    return unseal(base64ToUint8Array(stored.slice(SEALED_PREFIX.length)) as Uint8Array<ArrayBuffer>, key).catch(() => null);
}

/** With `copy`, only while the stored copy is still that one, not a newer one another page wrote. */
export function removeUnsavedEdits(docId: string, copy?: Uint8Array): Promise<void> {
    return removeCopy(KEY_PREFIX + docId, copy);
}

async function removeCopy(key: string, copy?: Uint8Array): Promise<void> {
    if (copy) {
        const stored = await readCopy(key);
        if (!stored || uint8ArrayToBase64(stored) !== uint8ArrayToBase64(copy)) return;
    }
    nextGeneration(key);
    removeKey(key);
}

/** The notes that have a copy of their text. */
export function unsavedEditDocIds(): string[] {
    return copyKeys([KEY_PREFIX]).map((key) => key.slice(KEY_PREFIX.length));
}

function copyKeys(prefixes = [KEY_PREFIX, TITLE_PREFIX]): string[] {
    const keys: string[] = [];
    try {
        for (let i = 0; i < localStorage.length; i++) {
            const key = localStorage.key(i);
            if (key && prefixes.some((prefix) => key.startsWith(prefix))) keys.push(key);
        }
    } catch {
        // Storage unavailable (private browsing): no copies
    }
    return keys;
}

export interface UnsavedTitle {
    title: string;
    /** The titles it replaces: the one it was typed over and the ones this page saved before it. */
    from: string[];
    /** When it was saved (ISO). */
    at: string;
}

export function saveUnsavedTitle(docId: string, title: UnsavedTitle): Promise<void> {
    return saveCopy(TITLE_PREFIX + docId, new TextEncoder().encode(JSON.stringify(title)));
}

/**
 * At boot, before the first sync: gives each note the title an earlier page copied on unload,
 * unless the database has it or a newer one. An applied copy stays until the next boot finds
 * its title in the database, as this write can be lost to the next unload too.
 */
export async function restoreUnsavedTitles(): Promise<void> {
    for (const key of copyKeys([TITLE_PREFIX])) {
        try {
            const copy = await readCopy(key);
            if (!copy) continue;
            const { title, from, at } = JSON.parse(new TextDecoder().decode(copy)) as UnsavedTitle;
            // Not a static import: logout uses this module without the database
            const { restoreTitle } = await import('@/lib/db');
            if (!(await restoreTitle(key.slice(TITLE_PREFIX.length), title, from, at))) await removeCopy(key, copy);
        } catch (err) {
            console.error('[unsavedEdits] Could not restore a title:', err);
        }
    }
}

/** Deletes every note's copies. */
export function removeAllUnsavedCopies(): void {
    for (const key of copyKeys()) {
        nextGeneration(key);
        removeKey(key);
    }
}

/** Logout: delete every note's copy and stop writing new ones in this page. */
export function discardAllUnsavedEdits(): void {
    discarded = true;
    removeAllUnsavedCopies();
}

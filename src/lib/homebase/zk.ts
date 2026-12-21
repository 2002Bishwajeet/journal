import { get, set, del, update } from 'idb-keyval';
import { retrieveIdentity } from '@homebase-id/js-lib/auth';
import {
    clearZkKeys,
    getSecurityContext,
    getZkDriveKey,
    refreshZkDriveKeys,
    saveZkAppKey,
    setZkKeyStorage,
    type DotYouClient,
} from '@homebase-id/js-lib/core';
import { ensureLocalKeys, loadStoreKey, usesEncryptedDatabase } from '@/lib/db/databaseKey';
import { seal, unseal } from '@/lib/db/sealed';
import { readString, writeString } from '@/lib/storage';
import { holdsDriveGrant } from '@/lib/agent/oldGrant';
import { JOURNAL_PRIVATE_DRIVE } from './config';
import { normalizeOdinId } from './shareTargets';

/**
 * Private notes on the zero-knowledge drive (#1535), opt-in per identity (#1539). js-lib keeps the
 * app's zero-knowledge key and its drive keys through the storage below: each value AES-GCM sealed
 * in IndexedDB, never plain in localStorage. The native app seals with its database's keychain key,
 * as it does the query cache, so the key is as safe as its shared secret; the web seals with a
 * non-extractable key this device makes once and keeps in IndexedDB.
 */
const OPT_IN_PREFIX = 'journal-zk-opt-in:';
const SIGN_OUTS_KEY = 'journal-zk-sign-outs';
const DEVICE_KEY = 'journal-zk-device-key';
const VALUE_PREFIX = 'journal-zk:';
const E2E_SWITCH = 'e2e-zk-private-notes';

let deviceKey: Promise<CryptoKey> | undefined;

// The first writer wins, so two tabs making one at once still share it.
const loadDeviceKey = () =>
    (deviceKey ??= (async () => {
        const stored = await get<CryptoKey>(DEVICE_KEY);
        if (stored) return stored;
        const fresh = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
        let kept = fresh;
        await update<CryptoKey>(DEVICE_KEY, (key) => (kept = key ?? fresh));
        return kept;
    })().catch((err: unknown) => {
        // An IndexedDB error now isn't one for the rest of the page
        deviceKey = undefined;
        throw err;
    }));

const atRestKey = () => (usesEncryptedDatabase() ? loadStoreKey() : loadDeviceKey());

setZkKeyStorage({
    async get(name) {
        const sealed = await get<Uint8Array<ArrayBuffer>>(VALUE_PREFIX + name);
        if (!sealed) return null;
        // No key now (the app lock, IndexedDB) throws, so the status is asked again rather than "locked"
        const key = atRestKey();
        await key;
        // One that won't open reads as missing: the device signs in again for it.
        return unseal(sealed, VALUE_PREFIX + name, key).then(
            (plain) => new TextDecoder().decode(plain),
            () => null,
        );
    },
    async set(name, value) {
        await set(VALUE_PREFIX + name, await seal(new TextEncoder().encode(value), VALUE_PREFIX + name, atRestKey()));
    },
    async remove(name) {
        await del(VALUE_PREFIX + name);
    },
});

const optInKey = (identity: string) => OPT_IN_PREFIX + normalizeOdinId(identity);

/** An e2e spec's private drive, whose token holds no drive key (#1540). */
const isE2eZk = () => import.meta.env.MODE === 'e2e' && readString(E2E_SWITCH) === '1';

/** The identity chose private notes on this device: its sign-ins ask for the zero-knowledge app key. */
export const isZkOptedIn = (identity: string) => readString(optInKey(identity)) === '1';

export const optInToZk = (identity: string) => writeString(optInKey(identity), '1');

/** The seam the providers read: the signed-in identity opted in to private notes. */
export const isZkEnabled = () => {
    const identity = retrieveIdentity();
    return !!identity && isZkOptedIn(identity);
};

const signOuts = () => Number(readString(SIGN_OUTS_KEY) ?? 0);

/** Sign-out: forgets the keys, and any sign-in still finishing (in any tab) drops the key it brings. */
export async function forgetZkKeys(): Promise<void> {
    writeString(SIGN_OUTS_KEY, String(signOuts() + 1));
    await clearZkKeys();
}

/**
 * Call when a sign-in starts; it returns that sign-in's save for the key it brought, which keeps
 * nothing when a sign-out came in between (odin-js#1089 review). A key means the owner approved
 * private notes, so only then is the identity opted in: a cancelled sign-in leaves them off.
 */
export function zkAppKeySaver() {
    const started = signOuts();
    return async (identity: string, appKey: Uint8Array | undefined) => {
        if (!appKey) return;
        optInToZk(identity);
        if (signOuts() !== started) return;
        // The native sign-in page opens no database, so nothing else asks the keychain for the store key.
        if (usesEncryptedDatabase()) await ensureLocalKeys();
        await saveZkAppKey(appKey);
        // A sign-out while it was sealed
        if (signOuts() !== started) await clearZkKeys();
    };
}

/** This device holds the private drive's key: a new note can be created there (#1540). An e2e spec's token holds none. */
export const zkDriveReady = async () => isE2eZk() || !!(await getZkDriveKey(JOURNAL_PRIVATE_DRIVE));

/** off: not opted in. locked: opted in, but this device has no key for the drive yet. ready: it has. */
type ZkStatus = 'off' | 'locked' | 'ready';

/** Refreshes the drive keys from the token (at every connect), then reads this device's state. */
export async function loadZkStatus(dotYouClient: DotYouClient): Promise<ZkStatus> {
    if (!isZkEnabled()) {
        // Turned on from another device: the app's registration has the private drive, so this device only needs the sign-in.
        const context = await getSecurityContext(dotYouClient).catch(() => null);
        return context && holdsDriveGrant(context, JOURNAL_PRIVATE_DRIVE) ? 'locked' : 'off';
    }
    // Offline, the keys from the last refresh still open the drive.
    await refreshZkDriveKeys(dotYouClient).catch((err: unknown) => console.warn('[zk] Could not refresh the drive keys:', err));
    return (await getZkDriveKey(JOURNAL_PRIVATE_DRIVE)) ? 'ready' : 'locked';
}

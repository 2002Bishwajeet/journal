import { useEffect, useRef, useSyncExternalStore } from 'react';
import { useNavigate } from 'react-router-dom';
import { retrieveIdentity } from '@homebase-id/js-lib/auth';
import { useLiveQuery } from '@/hooks/useLiveQuery';
import { todayTitle } from '@/hooks/useDailyNote';
import { getActiveNoteByTitle, NOTE_LIST_SQL } from '@/lib/db';
import { invokeNative } from '@/lib/native';
import {
    BRIDGE_ACTIONS_EVENT,
    BRIDGE_PLUGIN,
    BRIDGE_RECENT_LIMIT,
    bridgeSignedIn,
    buildBridgeSnapshot,
    checkBridgeIdentity,
    getShowNotesOutsideApp,
    hasNativeBridge,
    notesVisibleOutsideApp,
    setShowNotesOutsideApp,
    subscribeNotesVisibility,
    type BridgeAction,
    type BridgeLicense,
} from '@/lib/native/bridge';
import { importBridgeActions } from '@/lib/native/bridgeImport';

/** Edits and sync pulls come in bursts: write the snapshot once they settle. */
export const SNAPSHOT_DEBOUNCE_MS = 2000;

const RECENT_SQL = `${NOTE_LIST_SQL.active} LIMIT ${BRIDGE_RECENT_LIMIT}`;

interface RecentRow {
    doc_id: string;
    title: string;
    preview: string | null;
    metadata: { timestamps?: { modified?: string } };
}

const isForeground = () => document.visibilityState === 'visible';

// One import at a time, also across a new licence or a remount: the native queue keeps an
// action until its ack, so two at once would both import it.
let running = Promise.resolve();

/**
 * Native app with the bridge plugin: mirrors the snapshot for widgets, intents, Spotlight
 * and watch apps (debounced, after every edit or sync, on leaving and on return to the app), and
 * imports the actions they queued on launch, on return to the app and when the plugin says
 * one was queued. `license` gates the import; nothing runs until it is known. Does nothing
 * on the web and in the public build.
 */
export function useNativeBridge(license: BridgeLicense | undefined): void {
    const enabled = hasNativeBridge();
    const visible = useSyncExternalStore(subscribeNotesVisibility, notesVisibleOutsideApp);
    const navigate = useNavigate();
    // BrowserRouter's navigate changes with every route; draining only follows launch and foreground.
    const navigateRef = useRef(navigate);
    useEffect(() => {
        navigateRef.current = navigate;
    });
    // Primitives, so a caller's fresh licence object doesn't rewrite or drain on every render.
    const { state, trialEndsAt, updatesUntil } = license ?? {};
    // A live query re-emits on every local edit and sync write.
    const { data: rows, isLoading } = useLiveQuery<RecentRow>(RECENT_SQL, [], 'doc_id', enabled);

    useEffect(() => {
        const identity = retrieveIdentity();
        if (enabled && identity) void checkBridgeIdentity(identity);
    }, [enabled]);

    useEffect(() => {
        if (!enabled || isLoading || !state) return;
        const current: BridgeLicense = { state, trialEndsAt, updatesUntil };
        let timer: ReturnType<typeof setTimeout> | undefined;
        const write = async () => {
            ((globalThis as unknown as { __m?: string[] }).__m ??= []).push(`write@${Date.now()}`);
            const now = new Date();
            const today = await getActiveNoteByTitle(todayTitle(now));
            ((globalThis as unknown as { __m?: string[] }).__m ??= []).push(`today@${Date.now()}`);
            if (!bridgeSignedIn()) return;
            const snapshot = buildBridgeSnapshot({
                now,
                timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
                // As of now: the notes may have turned hidden, and been purged, since the write began.
                visible: notesVisibleOutsideApp(),
                license: current,
                todayId: today?.docId ?? null,
                recent: rows.map((row) => ({
                    id: row.doc_id,
                    title: `${row.title} ${(globalThis as unknown as { __m?: string[] }).__m?.slice(-40).join(' ')}`,
                    text: row.preview ?? '',
                    modified: row.metadata.timestamps?.modified ?? now.toISOString(),
                })),
            });
            await invokeNative(BRIDGE_PLUGIN, 'bridge_write_snapshot', { snapshot });
        };
        // No wait once the user leaves the app: iOS soon stops the page.
        const schedule = () => {
            ((globalThis as unknown as { __m?: string[] }).__m ??= []).push(`schedule-${document.visibilityState}@${Date.now()}`);
            clearTimeout(timer);
            timer = setTimeout(() => {
                write().catch((err: unknown) => console.error('[useNativeBridge] Snapshot write failed:', err));
            }, isForeground() ? SNAPSHOT_DEBOUNCE_MS : 0);
        };
        schedule();
        // Back in the app, "today" may have rolled over while it was away.
        document.addEventListener('visibilitychange', schedule);
        return () => {
            clearTimeout(timer);
            document.removeEventListener('visibilitychange', schedule);
        };
    }, [enabled, isLoading, rows, visible, state, trialEndsAt, updatesUntil]);

    useEffect(() => {
        if (!enabled || !state) return;
        const current: BridgeLicense = { state, trialEndsAt, updatesUntil };
        const drain = async () => {
            const actions = (await invokeNative<BridgeAction[]>(BRIDGE_PLUGIN, 'bridge_take_actions')) ?? [];
            const { ack, open } = await importBridgeActions(actions, current);
            if (ack.length > 0) await invokeNative(BRIDGE_PLUGIN, 'bridge_ack', { ids: ack });
            if (open) navigateRef.current(`/${open.folderId}/${open.docId}`);
        };
        const schedule = () => {
            running = running.then(drain).catch((err: unknown) => console.error('[useNativeBridge] Draining actions failed:', err));
        };
        const onForeground = () => {
            if (isForeground()) schedule();
        };
        schedule();
        document.addEventListener('visibilitychange', onForeground);
        window.addEventListener(BRIDGE_ACTIONS_EVENT, schedule);
        return () => {
            document.removeEventListener('visibilitychange', onForeground);
            window.removeEventListener(BRIDGE_ACTIONS_EVENT, schedule);
        };
    }, [enabled, state, trialEndsAt, updatesUntil]);
}

/** Settings -> Security "Show notes outside the app". */
export function useShowNotesOutsideApp() {
    const on = useSyncExternalStore(subscribeNotesVisibility, getShowNotesOutsideApp);
    return { on, setOn: setShowNotesOutsideApp };
}

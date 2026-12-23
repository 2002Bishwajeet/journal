import {
  useEffect,
  useState,
  useRef,
  useCallback,
  useMemo,
  type ReactNode,
} from "react";
import { SharePushProvider } from "@/lib/homebase/SharePushProvider";
import { useDotYouClientContext } from "@/components/auth";
import {
  SyncService,
  type SyncStatus,
  type SyncResult,
} from "@/lib/homebase/SyncService";
import {
  migrateExistingDataToSync,
  needsSyncMigration,
  getPendingSyncCount,
  getAppState,
  markPendingDelete,
} from "@/lib/db";
import { STORAGE_KEY_LAST_SYNC } from "@/lib/homebase";
import { migrateShareCircle } from "@/lib/homebase/shareCircleMigration";
import { SyncContext, type SyncContextType } from "@/hooks/useSyncService";
import type { SyncProgress } from "@/types";
import { useOnlineContext } from "@/hooks/useOnlineContext";
import { useJournalWebsocket } from "@/hooks/useJournalWebsocket";
import { restoreUnsavedTitles } from "@/lib/yjs/unsavedEdits";
import { appendLog } from "@/lib/diagnostics/logBuffer";

export interface PendingCount {
  notes: number;
  folders: number;
  images: number;
  savedSearches: number;
  /** Changes a sync will still send. */
  total: number;
  /** Changes sync stopped retrying (a permanent error, #874); not in `total`. */
  failed: number;
}

const RETRY_BACKOFF_MS = 5000; // 5 seconds between retry attempts

export function SyncProvider({ children }: { children: ReactNode }) {
  const dotYouClient = useDotYouClientContext();
  const [syncStatus, setSyncStatus] = useState<SyncStatus>("idle");
  const onlineContext = useOnlineContext();
  const [pendingCount, setPendingCount] = useState<PendingCount>({
    notes: 0,
    folders: 0,
    images: 0,
    savedSearches: 0,
    total: 0,
    failed: 0,
  });
  const [lastSyncResult, setLastSyncResult] = useState<SyncResult | null>(null);
  const [syncProgress, setSyncProgress] = useState<SyncProgress | null>(null);
  const [lastSyncedAt, setLastSyncedAt] = useState<Date | null>(null);

  // Refs for tracking state
  const hasInitialSynced = useRef(false);
  const hasMigrated = useRef(false);
  const hasMigratedShareCircle = useRef(false);
  const retryTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastSyncAttempt = useRef<number>(0);
  const syncFnRef = useRef<(() => Promise<void>) | null>(null);
  const syncStatusRef = useRef(syncStatus);

  // Create sync service instance (memoized)
  const syncService = useMemo(() => {
    if (!dotYouClient) return null;
    return new SyncService(dotYouClient, onlineContext);
  }, [dotYouClient, onlineContext]);

  // Update pending count
  const refreshPendingCount = useCallback(async () => {
    try {
      const counts = await getPendingSyncCount();
      setPendingCount({
        ...counts,
        total: counts.notes + counts.folders + counts.images + counts.savedSearches,
      });
    } catch (error) {
      console.error("[SyncProvider] Error getting pending count:", error);
    }
  }, []);

  // Run migration for existing data
  const runMigration = useCallback(async () => {
    if (hasMigrated.current) return;
    hasMigrated.current = true;

    try {
      const needsMigration = await needsSyncMigration();
      if (needsMigration) {
        console.log(
          "[SyncProvider] Migrating existing notes/folders to sync...",
        );
        const result = await migrateExistingDataToSync();
        console.log(
          `[SyncProvider] Migration complete: ${result.notes} notes, ${result.folders} folders`,
        );
        await refreshPendingCount();
      }
    } catch (error) {
      console.error("[SyncProvider] Migration error:", error);
      hasMigrated.current = false; // Allow retry
    }
  }, [refreshPendingCount]);

  // Schedule a retry using ref to avoid circular dependency
  const scheduleRetry = useCallback((delayMs = RETRY_BACKOFF_MS) => {
    if (retryTimeoutRef.current) clearTimeout(retryTimeoutRef.current);
    retryTimeoutRef.current = setTimeout(() => {
      if (navigator.onLine && syncFnRef.current) {
        syncFnRef.current();
      }
    }, delayMs);
  }, []);

  // Full sync function with offline check
  const sync = useCallback(async () => {
    if (!syncService) return;

    // Don't sync if offline
    if (!navigator.onLine) {
      console.debug("[SyncProvider] Offline, skipping sync");
      return;
    }

    // A sync is already running (SyncService would skip this call): leave it be
    if (syncService.getStatus() === "syncing") return;
    // Offline per the service's own context (SyncService would skip this call)
    if (!syncService.isOnline()) return;

    // Prevent too frequent syncs (debounce)
    const now = Date.now();
    if (now - lastSyncAttempt.current < 1000) {
      return;
    }
    lastSyncAttempt.current = now;

    // Clear any pending retry
    if (retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }

    const previousStatus = syncStatusRef.current;
    setSyncStatus("syncing");
    setSyncProgress(null); // Reset progress
    appendLog("info", "[SyncProvider] Sync started");
    try {
      // Safe progress updater that avoids synchronous updates during render
      const handleProgress = (progress: SyncProgress) => {
        requestAnimationFrame(() => {
          setSyncProgress(progress);
        });
      };

      const result = await syncService.sync(handleProgress);
      if (result.skipped) {
        // Not a sync: no finish log, status change or retry
        setSyncStatus(previousStatus);
        return;
      }
      setLastSyncResult(result);
      appendLog(
        "info",
        `[SyncProvider] Sync finished: pulled ${result.pulled.folders} folders, ${result.pulled.notes} notes; pushed ${result.pushed.folders} folders, ${result.pushed.notes} notes; ${result.errors.length} errors`,
      );

      // Clear progress safely
      requestAnimationFrame(() => {
        setSyncProgress(null);
      });

      // A failed run shows as an error until a sync that doesn't fail (#1170)
      if (!result.failed) setLastSyncedAt(new Date());
      setSyncStatus(result.failed ? "error" : "idle");

      if (result.errors.length > 0) {
        // A string, not the array: the log prints arrays as [Array(n)]. SyncService errors
        // are request or crypto messages, never note titles.
        console.warn(
          `[SyncProvider] Sync completed with errors: ${result.errors.join("; ")}`,
        );
        scheduleRetry();
      } else if (result.nextRetryAt) {
        // Retry what this pass skipped for backoff once the backoff ends (#263).
        // At least 1s so sync's debounce doesn't drop it.
        scheduleRetry(Math.max(result.nextRetryAt - Date.now(), 1000));
      }

      // Private notes (#1541): after a sync that worked, move what's left of the older notes
      if (!result.failed) {
        syncService.moveNotesToZk().catch((error) => console.error("[SyncProvider] Moving notes to private notes failed:", error));
      }

      // Once per sign-in, after a pull that worked: the local notes are complete (#734)
      if (result.errors.length === 0 && !hasMigratedShareCircle.current && dotYouClient) {
        hasMigratedShareCircle.current = true;
        migrateShareCircle(dotYouClient, dotYouClient.getHostIdentity() || "").catch((error) =>
          console.error("[SyncProvider] Share circle migration error:", error),
        );
        void new SharePushProvider(dotYouClient).sweepPlainMarkers();
      }

      await refreshPendingCount();
    } catch (error) {
      console.error("[SyncProvider] Sync error:", error);
      setSyncProgress(null); // Clear progress on error
      setSyncStatus("error");
      scheduleRetry();
    }
  }, [syncService, dotYouClient, refreshPendingCount, scheduleRetry]);

  // WebSocket for real-time updates — active when sync service is ready
  const websocketConnected = useJournalWebsocket({ isEnabled: !!syncService, syncService, onReconnect: sync });

  useEffect(() => {
    syncStatusRef.current = syncStatus;
  }, [syncStatus]);

  // Keep ref in sync with the latest sync function
  useEffect(() => {
    syncFnRef.current = sync;
  }, [sync]);

  // Sync a single note (for debounced saves)
  const syncNote = useCallback(
    async (docId: string) => {
      if (!syncService || !navigator.onLine) {
        // An offline edit is still waiting to sync — keep the count current so
        // sign-out warns it would be lost (#213).
        await refreshPendingCount();
        return;
      }
      try {
        await syncService.syncNote(docId);
        await refreshPendingCount();
      } catch (error) {
        console.error("[SyncProvider] Note sync error:", error);
      }
    },
    [syncService, refreshPendingCount],
  );

  // Sync a single folder
  const syncFolder = useCallback(
    async (folderId: string) => {
      if (!syncService || !navigator.onLine) return;
      try {
        await syncService.syncFolder(folderId);
        await refreshPendingCount();
      } catch (error) {
        console.error("[SyncProvider] Folder sync error:", error);
      }
    },
    [syncService, refreshPendingCount],
  );

  // Delete a note from remote
  const deleteNoteRemote = useCallback(
    async (docId: string) => {
      // Sync service not ready (starting up or signed out): queue the remote delete
      if (!syncService) return markPendingDelete(docId);
      try {
        await syncService.deleteNoteRemote(docId);
      } catch (error) {
        console.error("[SyncProvider] Note delete error:", error);
      }
    },
    [syncService],
  );

  // Soft-delete / restore a note remotely (archivalStatus). Throws on failure so
  // the caller can roll back the optimistic UI update (unlike a hard delete, a
  // half-applied trash would resurface on the next pull).
  const setNoteArchivalStatusRemote = useCallback(
    async (docId: string, status: number) => {
      if (!syncService) throw new Error("Sync service unavailable");
      await syncService.setNoteArchivalStatusRemote(docId, status);
    },
    [syncService],
  );

  // Delete a folder from remote
  const deleteFolderRemote = useCallback(
    async (folderId: string) => {
      // Sync service not ready (starting up or signed out): queue the remote delete
      if (!syncService) return markPendingDelete(folderId);
      try {
        await syncService.deleteFolderRemote(folderId);
      } catch (error) {
        console.error("[SyncProvider] Folder delete error:", error);
      }
    },
    [syncService],
  );

  const prevOnlineRef = useRef(onlineContext.isOnline);
  useEffect(() => {
    const wasOffline = !prevOnlineRef.current;
    prevOnlineRef.current = onlineContext.isOnline;

    if (onlineContext.isOnline && wasOffline) {
      console.log("[SyncProvider] Network online, syncing...");
      sync();
    }

    if (!onlineContext.isOnline && retryTimeoutRef.current) {
      clearTimeout(retryTimeoutRef.current);
      retryTimeoutRef.current = null;
    }
  }, [onlineContext.isOnline, sync]);

  // Initial setup: migration + sync on mount + visibility handler (throttled)
  useEffect(() => {
    if (!syncService) return;

    // Run migration first, then initial sync
    const initialize = async () => {
      await runMigration();

      if (!hasInitialSynced.current) {
        hasInitialSynced.current = true;
        // Before the sync, so a newer title from another device still wins
        await restoreUnsavedTitles();
        await refreshPendingCount();
        if (navigator.onLine) {
          sync();
        }
      }
    };

    initialize();

    // Sync when tab becomes visible (throttled to 60s to prevent excessive queries)
    const handleVisibility = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        const now = Date.now();
        // 60 seconds throttle for auto-sync on visibility
        if (now - lastSyncAttempt.current > 60000) {
          console.debug("[SyncProvider] Tab visible, syncing (throttled)...");
          sync();
        } else {
          console.debug(
            "[SyncProvider] Tab visible but sync throttled (last sync < 60s ago)",
          );
        }
      }
    };

    document.addEventListener("visibilitychange", handleVisibility);

    return () => {
      document.removeEventListener("visibilitychange", handleVisibility);
      if (retryTimeoutRef.current) {
        clearTimeout(retryTimeoutRef.current);
      }
    };
  }, [syncService, sync, runMigration, refreshPendingCount]);

  // Load initial lastSyncedAt from storage on mount
  useEffect(() => {
    const loadLastSyncedAt = async () => {
      const storedTime = await getAppState<number>(STORAGE_KEY_LAST_SYNC);
      if (storedTime) {
        setLastSyncedAt(new Date(storedTime));
      }
    };
    loadLastSyncedAt();
  }, []);

  const value: SyncContextType = {
    syncStatus,
    pendingCount,
    lastSyncResult,
    syncProgress,
    lastSyncedAt,
    websocketConnected,
    sync,
    syncNote,
    syncFolder,
    deleteNoteRemote,
    setNoteArchivalStatusRemote,
    deleteFolderRemote,
    refreshPendingCount,
    syncService,
  };

  return <SyncContext.Provider value={value}>{children}</SyncContext.Provider>;
}

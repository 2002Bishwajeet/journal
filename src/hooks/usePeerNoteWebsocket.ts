import { useCallback, useRef, useEffect } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { DotYouClient, TypedConnectionNotification, NotificationType, TargetDrive } from '@homebase-id/js-lib/core';
import { drivesEqual } from '@homebase-id/js-lib/helpers';
import { useWebsocketSubscriber } from './useWebsocketSubscriber';
import { JOURNAL_DRIVE, JOURNAL_FILE_TYPE, JOURNAL_PRIVATE_DRIVE } from '@/lib/homebase';
import type { SyncService } from '@/lib/homebase/SyncService';
import { getSyncRecord } from '@/lib/db';
import { toast } from 'sonner';

const PEER_WS_TYPES: NotificationType[] = ['fileAdded', 'fileModified', 'fileDeleted'];
const PEER_WS_DRIVES: TargetDrive[] = [JOURNAL_DRIVE];
// A note shared through Private Share is on the owner's zero-knowledge drive (#1542)
const PEER_WS_DRIVES_ZK: TargetDrive[] = [JOURNAL_PRIVATE_DRIVE];

interface UsePeerNoteWebsocketOptions {
    authorOdinId: string | undefined;
    noteUniqueId: string | undefined;
    isEnabled: boolean;
    syncService: SyncService | null;
}

export const usePeerNoteWebsocket = ({
    authorOdinId,
    noteUniqueId,
    isEnabled,
    syncService,
}: UsePeerNoteWebsocketOptions) => {
    const disconnectTimeRef = useRef<number | null>(null);
    // Undefined while it is looked up: nothing is subscribed until the drive is known
    const { data: zk } = useQuery({
        queryKey: ['peerNoteOnZkDrive', noteUniqueId],
        queryFn: async () => !!(await getSyncRecord(noteUniqueId!))?.zkDrive,
        enabled: isEnabled && !!noteUniqueId,
        // A file never changes drives
        staleTime: Infinity,
    });

    // Refs for stable callbacks — avoids WebSocket resubscription on prop changes
    // (rerender-use-ref-transient-values)
    const syncServiceRef = useRef(syncService);
    const noteUniqueIdRef = useRef(noteUniqueId);
    const authorOdinIdRef = useRef(authorOdinId);
    const zkRef = useRef(!!zk);
    useEffect(() => {
        syncServiceRef.current = syncService;
        noteUniqueIdRef.current = noteUniqueId;
        authorOdinIdRef.current = authorOdinId;
        zkRef.current = !!zk;
    }, [syncService, noteUniqueId, authorOdinId, zk]);

    const handleNotification = useCallback(
        async (_dotYouClient: DotYouClient, notification: TypedConnectionNotification) => {
            if (!syncServiceRef.current || !noteUniqueIdRef.current) return;

            // Only file notifications carry a header / targetDrive
            if (
                notification.notificationType !== 'fileAdded' &&
                notification.notificationType !== 'fileModified' &&
                notification.notificationType !== 'fileDeleted'
            ) return;

            const fileUniqueId = notification.header?.fileMetadata?.appData?.uniqueId;
            if (fileUniqueId !== noteUniqueIdRef.current) return;

            const zk = zkRef.current;
            if (!drivesEqual(notification.targetDrive, zk ? JOURNAL_PRIVATE_DRIVE : JOURNAL_DRIVE)) return;
            if (notification.header?.fileMetadata?.appData?.fileType !== JOURNAL_FILE_TYPE) return;

            if (notification.notificationType === 'fileAdded' || notification.notificationType === 'fileModified') {
                // handleRemoteNote writes to PGlite; the note list live query picks it up.
                try {
                    await syncServiceRef.current.handleRemoteNote(notification.header, zk);
                } catch (error) {
                    console.error('[PeerNoteWebsocket] handleRemoteNote failed:', error);
                }
            } else {
                await syncServiceRef.current.handleDeletedNote(notification.header, zk);
                toast('This shared note has been deleted by the author');
            }
        },
        [],
    );

    const handleDisconnect = useCallback(() => {
        disconnectTimeRef.current = Date.now();
    }, []);

    const handleReconnect = useCallback(async () => {
        if (!syncServiceRef.current || !noteUniqueIdRef.current || !authorOdinIdRef.current) return;
        disconnectTimeRef.current = null;
        try {
            const zk = zkRef.current;
            const freshFile = await syncServiceRef.current.getNoteProvider(zk).getNote(
                noteUniqueIdRef.current, authorOdinIdRef.current, { decrypt: false },
            );
            if (freshFile) {
                await syncServiceRef.current.handleRemoteNote(freshFile, zk);
            }
        } catch (error) {
            console.error('[PeerNoteWebsocket] Reconnect sync failed:', error);
        }
    }, []);

    const shouldSubscribe = isEnabled && !!authorOdinId && !!noteUniqueId && zk !== undefined;

    return useWebsocketSubscriber(
        shouldSubscribe ? handleNotification : undefined,
        authorOdinId,
        PEER_WS_TYPES,
        zk ? PEER_WS_DRIVES_ZK : PEER_WS_DRIVES,
        handleDisconnect,
        handleReconnect,
        `peer-note-${noteUniqueId}`,
    );
};

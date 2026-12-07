import { useCallback, useRef, useEffect } from 'react';
import type { DotYouClient, TypedConnectionNotification, ClientFileNotification } from '@homebase-id/js-lib/core';
import { drivesEqual } from '@homebase-id/js-lib/helpers';
import { useWebsocketSubscriber } from './useWebsocketSubscriber';
import { notifyNative } from '@/lib/notifyNative';
import {
    JOURNAL_DRIVE,
    JOURNAL_PRIVATE_DRIVE,
    JOURNAL_CONNECTOR_DRIVE,
    CONNECTOR_INDEX_FILE_TYPE,
    JOURNAL_FILE_TYPE,
    FOLDER_FILE_TYPE,
    COLLABORATION_INVITE_FILE_TYPE,
    COLLABORATIVE_FOLDER_ID,
} from '@/lib/homebase';
import type { SyncService } from '@/lib/homebase/SyncService';
import type { NotificationType } from '@homebase-id/js-lib/core';
import { WebSocketProcessQueue } from '@/lib/sync';
import { isZkEnabled } from '@/lib/homebase/zk';
import { useHasReadAccess } from '@/hooks/securityContext/useHasReadAccess';
import { requestConnectorPass } from '@/lib/agent/connectorMirror';

// Stable references to prevent useWebsocketSubscriber from re-subscribing
const WS_NOTIFICATION_TYPES: NotificationType[] = ['fileAdded', 'fileModified', 'fileDeleted'];
// Private notes (#1540): the zero-knowledge drive's events reach a device holding the app key.
// The "no subscriptions" of a ZK drive is the drive's allowSubscriptions (followers' data
// subscriptions); the app socket only needs Read on each drive it names (odin-core
// EstablishConnectionOptions.ApplyTo), which the ZK sign-in that opts the identity in grants.
// The connector drive (#1543), once the app may use it: an agent's write there starts a connector
// pass, which takes the write in.
// Indexed by zk + 2 * connector
const WS_DRIVES = [
    [JOURNAL_DRIVE],
    [JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE],
    [JOURNAL_DRIVE, JOURNAL_CONNECTOR_DRIVE],
    [JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE, JOURNAL_CONNECTOR_DRIVE],
];

interface UseJournalWebsocketOptions {
    isEnabled: boolean;
    syncService: SyncService | null;
    onReconnect: () => Promise<void>;
}

/**
 * Journal-specific WebSocket handler.
 * Uses a process queue to deduplicate rapid-fire notifications
 * (e.g., same file triggering fileAdded + fileModified in quick succession).
 * Notifications are batched by uniqueId and flushed after 700ms of inactivity.
 */
export const useJournalWebsocket = ({ isEnabled, syncService, onReconnect }: UseJournalWebsocketOptions) => {
    const disconnectTimeRef = useRef<number | null>(null);
    // Queue is created once in an effect — not during render
    const queueRef = useRef<WebSocketProcessQueue | null>(null);

    const processNotification = useCallback(async (notification: ClientFileNotification) => {
        if (!syncService) {
            console.warn('[JournalWebsocket] SyncService not available during queue flush');
            return;
        }

        try {
            if (drivesEqual(notification.targetDrive, JOURNAL_CONNECTOR_DRIVE)) {
                // Not the app's own index write. Run at once (#1543): a sync can be skipped while one runs.
                if (notification.header?.fileMetadata?.appData?.fileType !== CONNECTOR_INDEX_FILE_TYPE) requestConnectorPass();
            } else if (drivesEqual(notification.targetDrive, JOURNAL_PRIVATE_DRIVE)) {
                // Its header comes as stored and is opened here with the drive key; one that won't open is pulled instead
                if (notification.header?.fileMetadata?.appData?.fileType !== JOURNAL_FILE_TYPE) return;
                await (notification.notificationType === 'fileDeleted'
                    ? syncService.handleDeletedNote(notification.header, true)
                    : syncService.handleRemoteNote(notification.header, true)
                ).catch(onReconnect);
            } else if (
                (notification.notificationType === 'fileAdded' ||
                notification.notificationType === 'fileModified' ||
                notification.notificationType === 'statisticsChanged') &&
                drivesEqual(notification.targetDrive, JOURNAL_DRIVE)
            ) {
                const fileType = notification.header?.fileMetadata?.appData?.fileType;
                if (fileType === JOURNAL_FILE_TYPE) {
                    await syncService.handleRemoteNote(notification.header);
                } else if (fileType === FOLDER_FILE_TYPE) {
                    await syncService.handleRemoteFolder(notification.header);
                } else if (fileType === COLLABORATION_INVITE_FILE_TYPE) {
                    await syncService.handleInvitation(notification.header);
                    const content = notification.header?.fileMetadata?.appData?.content;
                    if (content) {
                        try {
                            const invite = typeof content === 'string' ? JSON.parse(content) : content;
                            if (invite.authorOdinId && invite.noteTitle) {
                                void notifyNative(
                                    `${invite.authorOdinId.split('.')[0]} shared "${invite.noteTitle}" with you`,
                                    '',
                                    `/${COLLABORATIVE_FOLDER_ID}/${invite.noteUniqueId}`,
                                    invite.noteUniqueId,
                                );
                            }
                        } catch { /* ignore parse errors for toast */ }
                    }
                }
            } else if (notification.notificationType === 'fileDeleted') {
                const fileType = notification.header?.fileMetadata?.appData?.fileType;
                if (fileType === JOURNAL_FILE_TYPE) {
                    await syncService.handleDeletedNote(notification.header);
                } else if (fileType === FOLDER_FILE_TYPE) {
                    await syncService.handleDeletedFolder(notification.header);
                } else if (fileType === COLLABORATION_INVITE_FILE_TYPE) {
                    await syncService.handleDeletedInvitation(notification.header);
                }
            }
        } catch (error) {
            console.error('[JournalWebsocket] Error processing queued notification:', error);
        }
    }, [syncService, onReconnect]);


    const processNotificationRef = useRef(processNotification);
    useEffect(() => {
        processNotificationRef.current = processNotification;
    }, [processNotification]);


    useEffect(() => {
        queueRef.current = new WebSocketProcessQueue((n) => processNotificationRef.current(n));
        return () => {
            queueRef.current?.destroy();
            queueRef.current = null;
        };
    }, []);

    const handleNotification = useCallback(
        async (_dotYouClient: DotYouClient, notification: TypedConnectionNotification) => {

            console.debug('[JournalWebsocket] Received notification:', notification.notificationType);

            if (
                notification.notificationType === 'fileAdded' ||
                notification.notificationType === 'fileModified' ||
                notification.notificationType === 'statisticsChanged' || notification.notificationType === 'fileDeleted'
            ) {
                queueRef.current?.enqueue(notification);
            }
        },
        []
    );

    const handleDisconnect = useCallback(() => {
        console.debug('[JournalWebsocket] Disconnected');
        disconnectTimeRef.current = Date.now();

        // Drain remaining queued items before disconnect
        queueRef.current?.drain().catch((error: unknown) => {
            console.error('[JournalWebsocket] Error draining queue on disconnect:', error);
        });
    }, []);

    const handleReconnect = useCallback(() => {
        console.debug('[JournalWebsocket] Reconnected');
        if (disconnectTimeRef.current) {
            onReconnect();
            disconnectTimeRef.current = null;
        }
    }, [onReconnect]);

    const connector = useHasReadAccess(JOURNAL_CONNECTOR_DRIVE) === true;

    return useWebsocketSubscriber(
        isEnabled ? handleNotification : undefined,
        undefined,
        WS_NOTIFICATION_TYPES,
        WS_DRIVES[Number(isZkEnabled()) + 2 * Number(connector)],
        handleDisconnect,
        handleReconnect,
        'useJournalWebsocket'
    );
};

import { useEffect, useRef } from 'react';
import { isNativeApp } from '@/lib/native';

type Premium = typeof import('@premium');

/** Native app: runs the latest `handler` whenever the tray event `listen` subscribes to arrives. */
export function useTrayEvent(listen: (premium: Premium, handler: () => void) => Promise<() => void>, handler: () => void): void {
    const latest = useRef(handler);
    useEffect(() => {
        latest.current = handler;
    });

    useEffect(() => {
        if (!isNativeApp()) return;
        let stopped = false;
        let unlisten: (() => void) | undefined;

        import('@premium')
            .then((premium) => listen(premium, () => latest.current()))
            .then((stop) => {
                if (stopped) stop();
                else unlisten = stop;
            })
            .catch((err: unknown) => console.error('[useTrayEvent] Failed to listen:', err));

        return () => {
            stopped = true;
            unlisten?.();
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- subscribes once; the handler is read through the ref
    }, []);
}

/**
 * Desktop app: when the tray menu's "New note" is picked, creates a note in the current
 * folder and opens it. The window may have been hidden; the webview and its sync keep
 * running. Does nothing on the web.
 */
export function useTrayNewNote(
    createAndOpen: (folderId: string | undefined) => Promise<void>,
    folderId: string | undefined,
): void {
    useTrayEvent((premium, handler) => premium.listenTrayNewNote(handler), () => void createAndOpen(folderId));
}

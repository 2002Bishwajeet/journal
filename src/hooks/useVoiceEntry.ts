import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { isNativeApp } from '@/lib/native';
import { openPaywall } from '@/lib/billing';
import { VOICE_ROUTE } from '@/lib/deepLink';
import type { VoiceEntry, VoiceTarget } from '@/lib/premiumStub';
import { useCanEdit } from '@/hooks/useCanEdit';
import { useTrayEvent } from '@/hooks/useTrayNewNote';

/**
 * Whether the voice-note entry points show (#1258): the native app with the premium module and
 * a speech engine that can hear. The PWA, a build without `native/` and a device with no
 * engine show none of them.
 */
export function useVoiceAvailable(): boolean {
    const { data } = useQuery({
        queryKey: ['voice-notes-available'],
        enabled: isNativeApp(),
        staleTime: 60_000,
        queryFn: async () => {
            const { voiceNotes } = await import('@premium');
            return voiceNotes ? voiceNotes.speechAvailable() : false;
        },
    });
    return data === true;
}

/**
 * Opens the capture screen and starts recording into `target`; a read-only app opens the paywall
 * instead. Only in-app entry points call this: the router state it sets is what starts a recording.
 */
export function useOpenVoice(target: VoiceTarget): () => void {
    const navigate = useNavigate();
    const canEdit = useCanEdit();
    return () => {
        if (!canEdit) return openPaywall();
        const entry: VoiceEntry = { start: true, ...target };
        navigate(VOICE_ROUTE, { state: entry });
    };
}

/** Desktop: the tray's "Voice note" and the voice shortcut run `open`; undefined (no speech engine) ignores them. */
export function useTrayVoice(open: (() => void) | undefined): void {
    useTrayEvent((premium, handler) => premium.listenTrayVoice(handler), () => open?.());
}

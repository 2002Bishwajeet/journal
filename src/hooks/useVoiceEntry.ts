import { useQuery } from '@tanstack/react-query';
import { useNavigate } from 'react-router-dom';
import { isNativeApp } from '@/lib/native';
import { openPaywall } from '@/lib/billing';
import { VOICE_ROUTE } from '@/lib/deepLink';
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

/** Opens the capture screen and starts recording; a read-only app opens the paywall instead. */
export function useOpenVoice(): () => void {
    const navigate = useNavigate();
    const canEdit = useCanEdit();
    return () => {
        if (canEdit) navigate(VOICE_ROUTE);
        else openPaywall();
    };
}

/** Desktop: the tray's "Voice note" and the voice shortcut open the capture screen too. */
export function useTrayVoice(): void {
    useTrayEvent((premium, handler) => premium.listenTrayVoice(handler), useOpenVoice());
}

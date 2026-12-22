import { useQuery } from '@tanstack/react-query';
import { getSyncRecord } from '@/lib/db';
import { onZkDrive } from '@/lib/homebase/noteDrive';
import type { DocumentMetadata } from '@/types';

/** Whether a note is on the private drive (#1540): undefined while it is looked up. */
export const useNoteOnZkDrive = (noteId: string, metadata: DocumentMetadata | undefined, enabled: boolean): boolean | undefined =>
    useQuery({
        queryKey: ['noteOnZkDrive', noteId],
        queryFn: async () => onZkDrive(await getSyncRecord(noteId), metadata),
        enabled,
        // The note can move while an older answer is cached (#1664)
        staleTime: 0,
    }).data;

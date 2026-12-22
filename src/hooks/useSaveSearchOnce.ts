import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

/** Saves a query once: the live list of saved searches lags the press, longer during a sync pull. */
export function useSaveSearchOnce(save: ((query: string) => Promise<void>) | undefined, savedQueries: string[]) {
    // Queries sent but not in the list yet.
    const sent = useRef(new Set<string>());
    useEffect(() => {
        for (const query of savedQueries) sent.current.delete(query);
    });

    return async (query: string) => {
        if (!save || sent.current.has(query)) return;
        sent.current.add(query);
        try {
            await save(query);
        } catch {
            sent.current.delete(query);
            toast.error("Couldn't save search");
        }
    };
}

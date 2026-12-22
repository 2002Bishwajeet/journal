import { useEffect, useRef } from 'react';
import { toast } from 'sonner';

/** Saves a query once: the live list of saved searches lags the press, longer during a sync pull. */
export function useSaveSearchOnce(save: ((query: string) => Promise<void>) | undefined, savedQueries: string[]) {
    const unlisted = useRef(new Set<string>());
    useEffect(() => {
        for (const query of savedQueries) unlisted.current.delete(query);
    });

    return async (query: string) => {
        if (!save || unlisted.current.has(query)) return;
        unlisted.current.add(query);
        try {
            await save(query);
        } catch {
            unlisted.current.delete(query);
            toast.error("Couldn't save search");
        }
    };
}

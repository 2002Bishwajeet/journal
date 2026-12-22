import { useEffect, useState } from 'react';
import { advancedSearch, filteredNotesQuery, NOTE_LIST_SQL } from '@/lib/db';
import { parseSearchQuery, toSearchFilters, type SearchFilters } from '@/lib/search/searchPlan';
import type { SavedSearch } from '@/types';
import { useLiveNoteList } from './useNotes';

/**
 * A saved search's notes (#1646). With only filters it is a live query. With free text the search
 * runs when it is opened (and on `refresh`), so an edit doesn't run it again; the notes it found
 * still come from the live list, so a new title shows and a trashed note goes.
 */
export function useSavedSearchNotes(
    search: SavedSearch | undefined,
    folders: ReadonlyArray<{ id: string; name: string }>,
) {
    const { text, tokens } = parseSearchQuery(search?.query ?? '');
    const filters = tokens.length ? toSearchFilters(tokens, new Map(folders.map((f) => [f.id, f.name]))) : undefined;
    const hasText = !!text.trim();

    const { sql, params } = hasText ? { sql: NOTE_LIST_SQL.active, params: [] } : filteredNotesQuery(filters);
    const { data, isLoading } = useLiveNoteList(sql, params, !!search);

    const [run, setRun] = useState(0);
    const [found, setFound] = useState<{ key: string; ids: Set<string> } | null>(null);
    const key = hasText ? JSON.stringify([search?.id, text, filters]) : null;
    useEffect(() => {
        if (!key) return;
        let cancelled = false;
        const [, words, narrowed] = JSON.parse(key) as [string, string, SearchFilters | null];
        void advancedSearch(words, { filters: narrowed ?? undefined }).then((results) => {
            if (!cancelled) setFound({ key, ids: new Set(results.map((r) => r.docId)) });
        });
        return () => {
            cancelled = true;
        };
    }, [key, run]);

    const ids = found?.key === key ? found?.ids : undefined;
    return {
        notes: hasText ? data.filter((note) => ids?.has(note.docId)) : data,
        isLoading: isLoading || (hasText && !ids),
        refresh: () => setRun((n) => n + 1),
    };
}

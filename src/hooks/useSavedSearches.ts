import { formatGuidId } from '@homebase-id/js-lib/helpers';
import { createSavedSearch, deleteSavedSearch, updateSavedSearch, SAVED_SEARCHES_SQL } from '@/lib/db';
import { getNewId } from '@/lib/utils';
import type { SavedSearch } from '@/types';
import { useLiveQuery } from './useLiveQuery';
import { useSyncService } from './useSyncService';

/** Saved searches (#1645). Changes are stored here first and go up with a sync: now, or the next one when offline. */
export function useSavedSearches() {
    const { sync, refreshPendingCount } = useSyncService();
    const { data: savedSearches, isLoading } = useLiveQuery<SavedSearch>(SAVED_SEARCHES_SQL, [], 'id');

    const save = async (write: Promise<void>) => {
        await write;
        await refreshPendingCount();
        void sync();
    };

    return {
        savedSearches,
        isLoading,
        createSearch: (name: string, query: string) => save(createSavedSearch({ id: formatGuidId(getNewId()), name, query })),
        renameSearch: (id: string, name: string) => save(updateSavedSearch(id, { name })),
        changeQuery: (id: string, query: string) => save(updateSavedSearch(id, { query })),
        deleteSearch: (id: string) => save(deleteSavedSearch(id)),
    };
}

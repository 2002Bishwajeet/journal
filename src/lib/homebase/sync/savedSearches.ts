import type { HomebaseFile } from '@homebase-id/js-lib/core';
import { formatGuidId, stringGuidsEqual } from '@homebase-id/js-lib/helpers';
import {
    applyRemoteSavedSearch,
    getEntityIdsInBackoff,
    getSavedSearchRows,
    markSavedSearchPushed,
    removeSavedSearch,
    resolveSyncErrorsForEntity,
    setSavedSearchFile,
} from '@/lib/db';
import { SAVED_SEARCH_FILE_TYPE } from '../config';
import type { SavedSearchesDriveProvider } from '../SavedSearchesDriveProvider';
import type { SyncContext } from './context';

/**
 * Pull, then push saved searches (#1645). Each run lists all their files, deleted ones included:
 * they are few, and a device whose LAST_SYNC predates this file type would miss some otherwise.
 * One that fails to push is recorded and retried like a note (sync_errors); an
 * error here never stops the note sync. Returns how many it pushed.
 */
export async function syncSavedSearches(ctx: SyncContext, provider: SavedSearchesDriveProvider): Promise<number> {
    try {
        await pull(ctx, provider);
        return await push(ctx, provider);
    } catch (error) {
        console.error('[SyncService] Saved searches sync failed:', error);
        return 0;
    }
}

async function pull(ctx: SyncContext, provider: SavedSearchesDriveProvider): Promise<void> {
    const files = await ctx.inboxProcessor.findChangesSince([SAVED_SEARCH_FILE_TYPE]);
    const local = new Map((await getSavedSearchRows()).map((row) => [row.id, row]));

    for (const file of files) {
        const { appData, versionTag } = file.fileMetadata;
        if (!appData.uniqueId) continue;
        const id = formatGuidId(appData.uniqueId);
        const row = local.get(id);
        try {
            if (file.fileState === 'deleted') {
                if (row) await removeSavedSearch(id);
            } else if (row?.deleted) {
                await setSavedSearchFile(id, file.fileId, versionTag);
            } else if (!row?.version_tag || !stringGuidsEqual(row.version_tag, versionTag)) {
                const content = await provider.readContent(file as HomebaseFile<string>);
                if (!content) throw new Error('No content');
                await applyRemoteSavedSearch({ ...content, id }, file.fileId, versionTag);
                await resolveSyncErrorsForEntity(id);
            }
        } catch (error) {
            console.error(`[SyncService] Pull of saved search ${id} failed:`, error);
        }
    }
}

async function push(ctx: SyncContext, provider: SavedSearchesDriveProvider): Promise<number> {
    let pushed = 0;
    const inBackoff = await getEntityIdsInBackoff('push');
    for (const { id, name, query, modified, deleted, pending, file_id, version_tag } of await getSavedSearchRows()) {
        if (!pending || inBackoff.has(id)) continue;
        try {
            if (deleted) {
                if (file_id) await provider.delete(file_id);
                await removeSavedSearch(id);
                pushed++;
                continue;
            }
            const content = { name, query, modified };
            const file = file_id && version_tag
                ? await provider.update(id, file_id, version_tag, content)
                : await provider.create(id, content);
            await markSavedSearchPushed(id, file.fileId, file.versionTag, modified);
            await resolveSyncErrorsForEntity(id);
            pushed++;
        } catch (error) {
            await ctx.logSyncError(id, 'search', 'push', error);
        }
    }
    return pushed;
}

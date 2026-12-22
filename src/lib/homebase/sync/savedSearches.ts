import type { HomebaseFile } from '@homebase-id/js-lib/core';
import { formatGuidId, stringGuidsEqual } from '@homebase-id/js-lib/helpers';
import {
    applyRemoteSavedSearch,
    getSavedSearchRows,
    markSavedSearchPushed,
    removeSavedSearch,
    setSavedSearchFile,
} from '@/lib/db';
import { SAVED_SEARCH_FILE_TYPE } from '../config';
import type { InboxProcessor } from '../InboxProcessor';
import type { SavedSearchesDriveProvider } from '../SavedSearchesDriveProvider';

/**
 * Pull, then push saved searches (#1645). Each run lists all their files, deleted ones included:
 * they are few, and a device whose LAST_SYNC predates this file type would miss some otherwise.
 * One that fails is logged and stays pending for the next sync; it never fails the note sync.
 */
export async function syncSavedSearches(inboxProcessor: InboxProcessor, provider: SavedSearchesDriveProvider): Promise<void> {
    try {
        await pull(inboxProcessor, provider);
        await push(provider);
    } catch (error) {
        console.error('[SyncService] Saved searches sync failed:', error);
    }
}

async function pull(inboxProcessor: InboxProcessor, provider: SavedSearchesDriveProvider): Promise<void> {
    const files = await inboxProcessor.findChangesSince([SAVED_SEARCH_FILE_TYPE]);
    const local = new Map((await getSavedSearchRows()).map((row) => [row.id, row]));

    for (const file of files) {
        const { appData, versionTag } = file.fileMetadata;
        if (!appData.uniqueId) continue;
        const id = formatGuidId(appData.uniqueId);
        const row = local.get(id);
        try {
            if (file.fileState === 'deleted') {
                // A delete wins over an unpushed change here
                if (row) await removeSavedSearch(id);
            } else if (row?.deleted) {
                await setSavedSearchFile(id, file.fileId, versionTag);
            } else if (!row?.version_tag || !stringGuidsEqual(row.version_tag, versionTag)) {
                const content = await provider.readContent(file as HomebaseFile<string>);
                if (!content) throw new Error('No content');
                await applyRemoteSavedSearch({ ...content, id }, file.fileId, versionTag);
            }
        } catch (error) {
            console.error(`[SyncService] Pull of saved search ${id} failed:`, error);
        }
    }
}

async function push(provider: SavedSearchesDriveProvider): Promise<void> {
    for (const { id, name, query, modified, deleted, pending, file_id, version_tag } of await getSavedSearchRows()) {
        if (!pending) continue;
        try {
            if (deleted) {
                // No file id after the pull above: it was never uploaded
                if (file_id) await provider.delete(file_id);
                await removeSavedSearch(id);
                continue;
            }
            const content = { name, query, modified };
            const file = file_id && version_tag
                ? await provider.update(id, file_id, version_tag, content)
                : await provider.create(id, content);
            await markSavedSearchPushed(id, file.fileId, file.versionTag, modified);
        } catch (error) {
            console.error(`[SyncService] Push of saved search ${id} failed:`, error);
        }
    }
}

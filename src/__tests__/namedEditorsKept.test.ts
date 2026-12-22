/**
 * #1664: an app version from before #1656 drops `editorOdinIds` from a header it saves, keeping
 * `recipients`. Pulling that header keeps the named editors and pushes them back. A header that
 * says `[]` is this version's own: the last name was removed.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { createTestDatabase, closeTestDatabase, resetTestDatabase } from './testDb';
import { getSearchIndexEntry, getSyncRecord, upsertSearchIndex, upsertSyncRecord } from '@/lib/db/queries';
import { fakeDotYouClient, fakeOnlineContext } from './fakes';

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
import { setTestDb } from './pgliteMock';

const { mockDsr } = vi.hoisted(() => ({ mockDsr: vi.fn() }));
vi.mock('@/lib/homebase/NotesDriveProvider', () => ({
    NotesDriveProvider: class NotesDriveProvider {
        dsrToContent = mockDsr;
        getNotePayload = async () => null;
    },
}));
vi.mock('@/lib/homebase/FolderDriveProvider', () => ({ FolderDriveProvider: class FolderDriveProvider {} }));
vi.mock('@/lib/homebase/InboxProcessor', () => ({ InboxProcessor: class InboxProcessor {} }));

import { SyncService } from '@/lib/homebase/SyncService';
import { MAIN_FOLDER_ID } from '@/lib/homebase/config';
import type { DocumentMetadata, NoteFileContent } from '@/types';

const NOTE_ID = '16641664-1664-1664-1664-166416641664';
const client = fakeDotYouClient();

const LOCAL: DocumentMetadata = {
    title: 'Shared',
    folderId: MAIN_FOLDER_ID,
    tags: [],
    timestamps: { created: '2026-12-01T00:00:00.000Z', modified: '2026-12-01T00:00:00.000Z' },
    excludeFromAI: false,
    isCollaborative: true,
    editorOdinIds: ['sam.id'],
    recipients: ['sam.id'],
};

async function pull(content: Partial<NoteFileContent>) {
    mockDsr.mockResolvedValue({ title: 'Shared', tags: [], isCollaborative: true, ...content });
    await new SyncService(client, fakeOnlineContext()).handleRemoteNote({
        fileId: 'file-1',
        fileMetadata: { versionTag: 'v2', updated: 2000, appData: { uniqueId: NOTE_ID, groupId: MAIN_FOLDER_ID } },
    } as never);
    return {
        editors: (await getSearchIndexEntry(NOTE_ID))!.metadata.editorOdinIds,
        status: (await getSyncRecord(NOTE_ID))!.syncStatus,
    };
}

beforeAll(async () => setTestDb(await createTestDatabase()));
afterAll(async () => closeTestDatabase());
beforeEach(async () => {
    await resetTestDatabase();
    await upsertSearchIndex({ docId: NOTE_ID, title: 'Shared', plainTextContent: '', metadata: LOCAL });
    await upsertSyncRecord({ localId: NOTE_ID, entityType: 'note', remoteFileId: 'file-1', versionTag: 'v1', syncStatus: 'synced' });
});

describe('named editors on pull (#1664)', () => {
    it('keeps them from a header an older version saved, and pushes them back', async () => {
        expect(await pull({ recipients: ['sam.id'] })).toEqual({ editors: ['sam.id'], status: 'pending' });
    });

    it('drops one who is no longer a recipient', async () => {
        expect(await pull({ recipients: ['pip.id'], odinIds: ['sam.id'] })).toEqual({ editors: undefined, status: 'synced' });
    });

    it('takes an empty list as removed, though the person stays a recipient through a circle', async () => {
        expect(await pull({ recipients: ['sam.id'], circleIds: ['c1'], editorOdinIds: [] })).toEqual({ editors: [], status: 'synced' });
    });
});

// @vitest-environment happy-dom
/**
 * Saved searches (#1645): useSavedSearches → PGlite → SyncService → the drive. Each device is its
 * own PGlite; the drive is stubbed at the SDK, and each test says what it lists.
 */
import { describe, it, expect, beforeAll, afterAll, beforeEach, vi } from 'vitest';
import { act, createElement } from 'react';
import { createRoot } from 'react-dom/client';
import { PGlite } from '@electric-sql/pglite';
import { unaccent } from '@electric-sql/pglite/contrib/unaccent';
import { SecurityGroupType } from '@homebase-id/js-lib/core';
import { initializeSchema } from '@/lib/db/schema';
import { fakeDotYouClient, fakeOnlineContext } from './fakes';

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
import { setTestDb } from './pgliteMock';

const drive = vi.hoisted(() => ({ query: vi.fn(), upload: vi.fn(), patch: vi.fn(), remove: vi.fn(), header: vi.fn() }));
vi.mock('@homebase-id/js-lib/core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@homebase-id/js-lib/core')>()),
    queryBatch: drive.query,
    uploadFile: drive.upload,
    patchFile: drive.patch,
    deleteFile: drive.remove,
    getFileHeader: drive.header,
    getContentFromHeaderOrPayload: async (_client: unknown, _drive: unknown, file: { fileMetadata: { appData: { content: string } } }) =>
        JSON.parse(file.fileMetadata.appData.content),
}));
vi.mock('@homebase-id/js-lib/peer', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@homebase-id/js-lib/peer')>()),
    processInbox: vi.fn(async () => ({ totalItems: 0, poppedCount: 0, oldestItemTimestamp: 0 })),
}));
const syncContext = vi.hoisted(() => ({ sync: vi.fn(async () => {}), refreshPendingCount: vi.fn(async () => {}) }));
vi.mock('@/hooks/useSyncService', () => ({ useSyncService: () => syncContext }));
const live = vi.hoisted(() => ({ sql: '' }));
vi.mock('@/hooks/useLiveQuery', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/hooks/useLiveQuery')>()),
    useLiveQuery: (sql: string) => {
        live.sql = sql;
        return { data: [], isLoading: false };
    },
}));

import { clearAllLocalData, clearRetryBackoff, countUnsyncedChanges, getPendingSyncCount, getPendingSyncItems } from '@/lib/db';
import { useSavedSearches } from '@/hooks/useSavedSearches';
import { InboxProcessor } from '@/lib/homebase/InboxProcessor';
import { SyncService } from '@/lib/homebase/SyncService';
import {
    COLLABORATION_INVITE_FILE_TYPE,
    FOLDER_FILE_TYPE,
    JOURNAL_FILE_TYPE,
    SAVED_SEARCH_DATA_TYPE,
    SAVED_SEARCH_FILE_TYPE,
} from '@/lib/homebase/config';
import type { SavedSearch } from '@/types';

const T0 = Date.now();
const ID = '11111111-1111-4111-8111-111111111111';

let phone: PGlite;
let laptop: PGlite;
let searches: ReturnType<typeof useSavedSearches>;

function Probe({ onRender }: { onRender: (hook: typeof searches) => void }) {
    onRender(useSavedSearches());
    return null;
}

const listOn = async (device: PGlite) => (await device.query<SavedSearch>(live.sql)).rows;

async function syncOn(device: PGlite) {
    setTestDb(device);
    return new SyncService(fakeDotYouClient(), fakeOnlineContext()).sync();
}

/** What the drive lists for saved searches; every other query is empty. */
const driveLists = (...files: unknown[]) =>
    drive.query.mockImplementation(async (_client: unknown, params: { fileType: number[] }) => ({
        searchResults: params.fileType.includes(SAVED_SEARCH_FILE_TYPE) ? files : [],
        cursorState: '',
    }));

const file = (id: string, versionTag: string, content: string) => ({
    fileId: `file-${id}`,
    fileState: 'active',
    // The server sends ids without dashes
    fileMetadata: { versionTag, appData: { uniqueId: id.replaceAll('-', ''), fileType: SAVED_SEARCH_FILE_TYPE, content } },
});
const deletedFile = (id: string) => ({ ...file(id, 'gone', ''), fileState: 'deleted' });
const remote = (name: string, query: string, modified: number) => JSON.stringify({ name, query, modified });

/** The metadata of the last file sent to the drive, created or updated. */
const uploaded = () => drive.upload.mock.lastCall![2];
const patched = () => drive.patch.mock.lastCall![3];

beforeAll(async () => {
    (globalThis as unknown as { IS_REACT_ACT_ENVIRONMENT: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
    [phone, laptop] = await Promise.all([0, 1].map(async () => {
        const db = new PGlite({ extensions: { unaccent } });
        await initializeSchema(db);
        return db;
    }));
    act(() => createRoot(document.createElement('div')).render(createElement(Probe, { onRender: (hook) => { searches = hook; } })));
});
afterAll(async () => { await Promise.all([phone.close(), laptop.close()]); });

beforeEach(async () => {
    vi.restoreAllMocks();
    vi.clearAllMocks();
    vi.spyOn(Date, 'now').mockReturnValue(T0);
    for (const device of [phone, laptop]) await device.exec('DELETE FROM saved_searches; DELETE FROM sync_errors');
    driveLists();
    drive.upload.mockImplementation(async (_c: unknown, _i: unknown, metadata: { appData: { uniqueId: string } }) => ({
        file: { fileId: `file-${metadata.appData.uniqueId}` },
        newVersionTag: 'v1',
    }));
    drive.patch.mockResolvedValue({ newVersionTag: 'v2' });
    drive.remove.mockResolvedValue(true);
    drive.header.mockResolvedValue({ sharedSecretEncryptedKeyHeader: 'key' });
    setTestDb(phone);
});

/** A search both devices already synced, as version v1. */
async function onBothDevices() {
    driveLists(file(ID, 'v1', remote('Work', 'tag:work', T0)));
    await syncOn(phone);
    await syncOn(laptop);
    setTestDb(phone);
}

describe('changes made offline reach a second client after a sync', () => {
    it('create', async () => {
        await searches.createSearch('Work', 'tag:work  "to do"');
        const [created] = await listOn(phone);
        expect(created).toMatchObject({ name: 'Work', query: 'tag:work  "to do"' });
        expect(drive.upload).not.toHaveBeenCalled();
        expect(syncContext.sync).toHaveBeenCalledOnce();

        await syncOn(phone);
        driveLists(file(created.id, 'v1', uploaded().appData.content));
        await syncOn(laptop);

        expect(await listOn(laptop)).toEqual([created]);
        await syncOn(phone);
        expect(drive.upload).toHaveBeenCalledOnce();
    });

    it('rename and change the query', async () => {
        await onBothDevices();
        await searches.renameSearch(ID, 'Job');
        await searches.changeQuery(ID, 'tag:job');

        await syncOn(phone);
        expect(patched().versionTag).toBe('v1');
        driveLists(file(ID, 'v2', patched().appData.content));
        await syncOn(laptop);

        expect(await listOn(laptop)).toEqual([{ id: ID, name: 'Job', query: 'tag:job' }]);
        await syncOn(phone);
        expect(drive.patch).toHaveBeenCalledOnce();
    });

    it('delete', async () => {
        await onBothDevices();
        await searches.deleteSearch(ID);
        expect(await listOn(phone)).toEqual([]);

        await syncOn(phone);
        expect(drive.remove.mock.lastCall![2]).toBe(`file-${ID}`);
        driveLists(deletedFile(ID));
        await syncOn(laptop);

        expect(await listOn(laptop)).toEqual([]);
    });
});

describe('two devices', () => {
    it('that each add a search end up with both', async () => {
        const OTHER = '22222222-2222-4222-8222-222222222222';
        await searches.createSearch('Mine', 'a');
        driveLists(file(OTHER, 'v1', remote('Theirs', 'b', T0)));

        await syncOn(phone);
        expect((await listOn(phone)).map((s) => s.name)).toEqual(['Mine', 'Theirs']);

        const { uniqueId, content } = uploaded().appData;
        setTestDb(laptop);
        driveLists(file(OTHER, 'v1', remote('Theirs', 'b', T0)), file(uniqueId, 'v1', content));
        await syncOn(laptop);
        expect(await listOn(laptop)).toEqual(await listOn(phone));
    });

    it('that change the same one keep the remote change when it is newer', async () => {
        await onBothDevices();
        await searches.renameSearch(ID, 'Older');
        driveLists(file(ID, 'v2', remote('Newer', 'b', T0 + 5000)));

        await syncOn(phone);

        expect((await listOn(phone))[0].name).toBe('Newer');
        expect(drive.patch).not.toHaveBeenCalled();
    });

    it('that change the same one keep the local change when it is newer, sent over the remote version', async () => {
        await onBothDevices();
        vi.spyOn(Date, 'now').mockReturnValue(T0 + 9000);
        await searches.renameSearch(ID, 'Newer');
        driveLists(file(ID, 'v2', remote('Older', 'b', T0 + 5000)));

        await syncOn(phone);

        expect((await listOn(phone))[0].name).toBe('Newer');
        expect(patched().versionTag).toBe('v2');
        expect(JSON.parse(patched().appData.content)).toMatchObject({ name: 'Newer', modified: T0 + 9000 });
    });

    it('whose clocks differ: a change to a pulled search is newer even when this clock is behind', async () => {
        driveLists(file(ID, 'v1', remote('Work', 'a', T0 + 60_000)));
        await syncOn(phone);
        await searches.renameSearch(ID, 'Job');

        await syncOn(phone);

        expect(JSON.parse(patched().appData.content)).toMatchObject({ name: 'Job', modified: T0 + 60_001 });
    });

    it('keep a deleted search deleted when the other one has an unsent change', async () => {
        await onBothDevices();
        await searches.renameSearch(ID, 'Stale');
        driveLists(deletedFile(ID));

        await syncOn(phone);

        expect(await listOn(phone)).toEqual([]);
        expect(drive.upload).not.toHaveBeenCalled();
        expect(drive.patch).not.toHaveBeenCalled();
    });

    it('keep a search deleted here when the other one changed it, and retry a delete that failed', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await onBothDevices();
        await searches.deleteSearch(ID);
        driveLists(file(ID, 'v2', remote('Newer', 'b', T0 + 5000)));
        drive.remove.mockRejectedValueOnce(new Error('503'));

        await syncOn(phone);
        expect(await listOn(phone)).toEqual([]);
        expect(await getPendingSyncItems()).toMatchObject([{ kind: 'search', isDelete: true }]);
        await clearRetryBackoff();
        await syncOn(phone);

        expect(await listOn(phone)).toEqual([]);
        expect(drive.remove).toHaveBeenCalledTimes(2);
        expect((await getPendingSyncCount()).savedSearches).toBe(0);
    });
});

describe('sync', () => {
    it('keeps a change made during the push of an older one pending', async () => {
        await searches.createSearch('First', 'a');
        const [{ id }] = await listOn(phone);
        drive.upload.mockImplementationOnce(async () => {
            await searches.renameSearch(id, 'Second');
            return { file: { fileId: 'f' }, newVersionTag: 'v1' };
        });
        await syncOn(phone);

        driveLists(file(id, 'v1', uploaded().appData.content));
        await syncOn(phone);

        expect(JSON.parse(patched().appData.content).name).toBe('Second');
    });

    it('deletes the file of a search deleted while its upload ran', async () => {
        await searches.createSearch('Gone', 'a');
        const [{ id }] = await listOn(phone);
        drive.upload.mockImplementationOnce(async () => {
            await searches.deleteSearch(id);
            return { file: { fileId: 'f' }, newVersionTag: 'v1' };
        });
        await syncOn(phone);
        await syncOn(phone);

        expect(drive.remove.mock.lastCall![2]).toBe('f');
    });

    it('still succeeds when saved searches fail, and sends them next time', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await searches.createSearch('Work', 'a');
        drive.upload.mockRejectedValueOnce(new Error('503'));

        const result = await syncOn(phone);
        expect(result.errors).toEqual([]);
        expect(result.failed).toBeUndefined();
        expect(result.nextRetryAt).toBeGreaterThan(T0);
        expect((await getPendingSyncCount()).savedSearches).toBe(1);

        await clearRetryBackoff();
        await syncOn(phone);
        expect((await getPendingSyncCount()).savedSearches).toBe(0);
        expect(await getPendingSyncItems()).toEqual([]);
    });

    it('stops retrying one the server refuses, lists it with the reason, and sends it again once it changes', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        await searches.createSearch('Work', 'a');
        drive.upload.mockRejectedValueOnce(Object.assign(new Error('refused'), { response: { status: 400, data: { title: 'Too long' } } }));

        await syncOn(phone);
        await syncOn(phone);
        expect(drive.upload).toHaveBeenCalledTimes(1);
        expect(await getPendingSyncCount()).toMatchObject({ savedSearches: 0, failed: 1 });
        expect(await getPendingSyncItems()).toMatchObject([
            { kind: 'search', status: 'failed', title: 'Work', isDelete: false, error: { message: 'HTTP 400: Too long' } },
        ]);

        const [{ id }] = await listOn(phone);
        await searches.changeQuery(id, 'b');
        await syncOn(phone);
        expect(drive.upload).toHaveBeenCalledTimes(2);
        expect(await getPendingSyncCount()).toMatchObject({ savedSearches: 0, failed: 0 });
    });

    it('counts an unsent search as unsynced, and sign-out clears it', async () => {
        const before = await countUnsyncedChanges(phone);
        await searches.createSearch('Work', 'a');
        expect(await countUnsyncedChanges(phone)).toBe(before + 1);

        await clearAllLocalData();
        expect(await listOn(phone)).toEqual([]);
    });
});

describe('the files', () => {
    it('notes sync ignores them: its pull asks only for notes, folders and invitations', async () => {
        await new InboxProcessor(fakeDotYouClient()).processChanges();

        const asked = drive.query.mock.calls.flatMap(([, params]) => params.fileType);
        expect(asked.sort()).toEqual([JOURNAL_FILE_TYPE, FOLDER_FILE_TYPE, COLLABORATION_INVITE_FILE_TYPE].sort());
        expect(asked).not.toContain(SAVED_SEARCH_FILE_TYPE);
    });

    it('are encrypted, owner-only, file type 611 and data type 713', async () => {
        await searches.createSearch('Work', 'a');
        const [{ id }] = await listOn(phone);
        await syncOn(phone);

        expect([SAVED_SEARCH_FILE_TYPE, SAVED_SEARCH_DATA_TYPE]).toEqual([611, 713]);
        expect(uploaded()).toMatchObject({
            allowDistribution: false,
            isEncrypted: true,
            accessControlList: { requiredSecurityGroup: SecurityGroupType.Owner },
            appData: { uniqueId: id, fileType: 611, dataType: 713 },
        });
        expect(drive.upload.mock.lastCall![5]).toBe(true);
    });
});

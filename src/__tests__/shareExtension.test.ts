// @vitest-environment happy-dom
/** #1018: shares from the iOS Share Extension, with the premium plugin mocked, over the real PGlite schema. */
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import type { PGlite } from '@electric-sql/pglite';
import { stringGuidsEqual } from '@homebase-id/js-lib/helpers';
import { yXmlFragmentToProseMirrorRootNode } from 'y-prosemirror';
import type { Node as PMNode } from '@tiptap/pm/model';
import { closeTestDatabase, createTestDatabase, resetTestDatabase } from './testDb';

const { invoke, toast, prepareImageForUpload } = vi.hoisted(() => ({
    invoke: vi.fn(),
    toast: { error: vi.fn() },
    // happy-dom has no createImageBitmap; the ingest itself is covered in imageIngest.test.ts
    prepareImageForUpload: vi.fn(),
}));

vi.mock('@/lib/db/pglite', () => import('./pgliteMock'));
vi.mock('@tauri-apps/api/core', () => ({ invoke }));
vi.mock('sonner', () => ({ toast }));
vi.mock('@/lib/images/imageIngest', () => ({ prepareImageForUpload }));

import { setTestDb } from './pgliteMock';
import { editorSchema } from '@/lib/agent/editEngine';
import { getPendingImageUploads, getSearchIndexEntry, getSyncRecord } from '@/lib/db/queries';
import { MAIN_FOLDER_ID } from '@/lib/homebase';
import {
    hasShareExtension,
    importPendingShares,
    importSharesWhileMounted,
    type PendingShare,
} from '@/lib/native/shareExtension';
import { loadLocalYDoc } from '@/lib/yjs/loadDoc';

const PLUGIN = 'journal-shares';
const PNG = { name: 'photo-0.png', type: 'image/png' };

const share = (fields: Partial<PendingShare>): PendingShare => ({ id: crypto.randomUUID(), images: [], ...fields });

/** The App Group: `shares_pending` lists the shares, `shares_delete` drops one. */
function appGroup(shares: PendingShare[], onDelete?: () => Promise<void>) {
    invoke.mockImplementation(async (cmd: string, args?: { id?: string }) => {
        const command = cmd.replace(`plugin:${PLUGIN}|`, '');
        if (command === 'shares_pending') return [...shares];
        if (command === 'shares_image') return { data: btoa('\x01\x02\x03') };
        if (command === 'shares_delete') {
            await onDelete?.();
            shares.splice(0, shares.length, ...shares.filter((s) => s.id !== args!.id));
        }
    });
    return shares;
}

async function noteOf({ id }: PendingShare) {
    const entry = (await getSearchIndexEntry(id))!;
    const doc = (await loadLocalYDoc(id))!;
    const root = yXmlFragmentToProseMirrorRootNode(doc.getXmlFragment('prosemirror'), editorSchema);
    root.check();
    const blocks: string[] = [];
    root.forEach((node) => void blocks.push(node.textContent));
    const images: PMNode[] = [];
    root.descendants((node) => void (node.type.name === 'image' && images.push(node)));
    return { title: entry.title, folderId: entry.metadata.folderId, blocks, images };
}

let db: PGlite;
const noteCount = async () => (await db.query('SELECT doc_id FROM search_index')).rows.length;
const deletes = () => invoke.mock.calls.filter(([cmd]) => cmd === `plugin:${PLUGIN}|shares_delete`);

beforeAll(async () => {
    db = await createTestDatabase();
    setTestDb(db);
});
afterAll(async () => {
    await closeTestDatabase();
});
beforeEach(async () => {
    await resetTestDatabase();
    vi.restoreAllMocks();
    invoke.mockReset();
    toast.error.mockReset();
    prepareImageForUpload.mockReset().mockImplementation(async (file: File) => file);
    window.__JOURNAL_NATIVE__ = { platform: 'ios', plugins: [PLUGIN] };
});

describe('import mapping', () => {
    it('text becomes the body of a Shared Note in the main folder', async () => {
        const text = share({ text: 'First line\nSecond line' });
        appGroup([text]);
        await importPendingShares();
        expect(await noteOf(text)).toEqual({
            title: 'Shared Note',
            folderId: MAIN_FOLDER_ID,
            blocks: ['First line', 'Second line'],
            images: [],
        });
    });

    it('a URL becomes the body, under the page title', async () => {
        const page = share({ title: 'Example Domain', url: 'https://example.com/' });
        const bare = share({ url: 'https://example.com/bare' });
        appGroup([page, bare]);
        await importPendingShares();
        expect(await noteOf(page)).toMatchObject({ title: 'Example Domain', blocks: ['https://example.com/'] });
        expect(await noteOf(bare)).toMatchObject({ title: 'Shared Note', blocks: ['https://example.com/bare'] });
    });

    it('text with a URL has the URL under the text', async () => {
        const both = share({ text: 'Read this', url: 'https://example.com/' });
        appGroup([both]);
        await importPendingShares();
        expect(await noteOf(both)).toMatchObject({ blocks: ['Read this', 'https://example.com/'] });
    });

    it('an image is queued as an upload of the note and shown in it, under any text', async () => {
        const photo = share({ images: [PNG] });
        const captioned = share({ text: 'Lunch', images: [PNG] });
        appGroup([photo, captioned]);
        await importPendingShares();

        const [upload] = await getPendingImageUploads(photo.id);
        expect(upload).toMatchObject({ contentType: 'image/png', status: 'pending' });
        expect(Array.from(upload.blobData)).toEqual([1, 2, 3]);
        const note = await noteOf(photo);
        expect(note).toMatchObject({ title: 'Shared Note', blocks: [''] });
        expect(note.images).toHaveLength(1);
        expect(stringGuidsEqual(note.images[0].attrs['data-pending-id'], upload.id)).toBe(true);
        expect(note.images[0].attrs.src).toMatch(/^blob:/);
        expect(await noteOf(captioned)).toMatchObject({ blocks: ['Lunch', ''] });
        expect(invoke).toHaveBeenCalledWith(`plugin:${PLUGIN}|shares_image`, { name: PNG.name });
    });

    it('an image that cannot be read is left out, with a message', async () => {
        prepareImageForUpload.mockRejectedValue(new Error('no decoder'));
        const photo = share({ text: 'Caption', images: [PNG] });
        const held = appGroup([photo]);
        await importPendingShares();
        expect(await noteOf(photo)).toMatchObject({ blocks: ['Caption'], images: [] });
        expect(toast.error).toHaveBeenCalledTimes(1);
        expect(held).toEqual([]);
    });
});

describe('importPendingShares', () => {
    it('deletes a share only after its note is saved', async () => {
        const text = share({ text: 'Keep me' });
        let savedAtDelete = false;
        const held = appGroup([text], async () => {
            savedAtDelete = (await getSyncRecord(text.id))?.syncStatus === 'pending' && (await getSearchIndexEntry(text.id)) !== null;
        });
        await importPendingShares();
        expect(savedAtDelete).toBe(true);
        expect(held).toEqual([]);
    });

    it('keeps a share whose save failed, imports the others, and saves it once the next time', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const photo = share({ text: 'Later', images: [PNG] });
        const other = share({ text: 'Fine' });
        const held = appGroup([photo, other]);
        // The save stops before the last write, the sync record, as when iOS kills the app.
        const query = db.query.bind(db);
        let failed = false;
        vi.spyOn(db, 'query').mockImplementation(((sql: string, ...rest: unknown[]) => {
            if (!failed && sql.includes('INSERT INTO sync_records')) {
                failed = true;
                return Promise.reject(new Error('killed'));
            }
            return (query as (...args: unknown[]) => unknown)(sql, ...rest);
        }) as typeof db.query);

        await importPendingShares();
        expect(held).toEqual([photo]);
        expect(await getSearchIndexEntry(other.id)).not.toBeNull();

        await importPendingShares();
        expect(held).toEqual([]);
        expect(await noteOf(photo)).toMatchObject({ blocks: ['Later', ''] });
        expect(await getPendingImageUploads(photo.id)).toHaveLength(1);
    });

    it('makes one note when the delete was lost', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        const text = share({ text: 'Once' });
        appGroup([text], () => Promise.reject(new Error('lost')));
        await importPendingShares();
        const held = appGroup([text]);
        await importPendingShares();
        expect(held).toEqual([]);
        expect(await noteCount()).toBe(1);
        expect(await noteOf(text)).toMatchObject({ blocks: ['Once'] });
    });
});

describe('importSharesWhileMounted', () => {
    it('imports at launch and on each return to the app, until it stops', async () => {
        const held = appGroup([share({ text: 'At launch' })]);
        const stop = importSharesWhileMounted();
        await vi.waitFor(() => expect(held).toEqual([]));

        const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
        invoke.mockClear();
        document.dispatchEvent(new Event('visibilitychange'));
        expect(invoke).not.toHaveBeenCalled();

        held.push(share({ text: 'While away' }));
        visibility.mockReturnValue('visible');
        // Two events for one share import it once.
        document.dispatchEvent(new Event('visibilitychange'));
        document.dispatchEvent(new Event('visibilitychange'));
        await vi.waitFor(() => expect(held).toEqual([]));
        expect(deletes()).toHaveLength(1);
        expect(await noteCount()).toBe(2);

        stop();
        await vi.waitFor(() => expect(invoke.mock.lastCall?.[0]).toBe(`plugin:${PLUGIN}|shares_pending`));
        invoke.mockClear();
        document.dispatchEvent(new Event('visibilitychange'));
        await new Promise((resolve) => setTimeout(resolve, 0));
        expect(invoke).not.toHaveBeenCalled();
    });

    it('does nothing in the public build, on the web or on another platform', () => {
        for (const native of [undefined, { platform: 'ios' as const, plugins: [] }, { platform: 'android' as const, plugins: [PLUGIN] }]) {
            window.__JOURNAL_NATIVE__ = native;
            expect(hasShareExtension()).toBe(false);
            importSharesWhileMounted()();
        }
        expect(invoke).not.toHaveBeenCalled();
    });
});

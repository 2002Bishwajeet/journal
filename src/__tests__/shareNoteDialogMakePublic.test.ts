// @vitest-environment happy-dom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createRoot, type Root } from 'react-dom/client';
import { act, createElement } from 'react';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

const { syncRecord, syncNote, makeNotePublic, makeNotePrivate, mutate, mutateAsync, notes, access, missingPermissions } = vi.hoisted(() => ({
    syncRecord: { current: undefined as { remoteFileId?: string } | undefined },
    syncNote: vi.fn(async () => {}),
    makeNotePublic: vi.fn(async () => ({ versionTag: 'v2', previousVersionTag: 'v1' })),
    makeNotePrivate: vi.fn(async () => ({ versionTag: 'v3', previousVersionTag: 'v2' })),
    missingPermissions: { current: undefined as { url: string } | undefined },
    mutate: vi.fn(),
    mutateAsync: vi.fn(async () => {}),
    notes: { current: [] as { docId: string; metadata: { shareIndexable?: boolean; isPublic?: boolean; isCollaborative?: boolean; odinIds?: string[] } }[] },
    // The people part's state, as useShareAccess hands it to the dialog
    access: { current: {} as Record<string, unknown> },
}));

vi.mock('@/hooks/auth', () => ({ useAuth: () => ({ getIdentity: () => 'frodo.dotyou.cloud' }) }));
vi.mock('@/components/auth', () => ({ useDotYouClientContext: () => ({ getHostIdentity: () => 'me.id' }) }));
vi.mock('@/hooks/useNotes', () => ({
    useNotes: () => ({ get: { data: notes.current }, setNotePublic: { mutate }, setShareCard: { mutateAsync } }),
}));
vi.mock('@/hooks/useSyncService', () => ({ useSyncService: () => ({ syncNote }) }));
vi.mock('@/hooks/useShareCardPreview', () => ({ useShareCardPreview: () => ({}) }));
vi.mock('@/hooks/useShareAccess', () => ({
    useShareAccess: () => ({ ...access.current, note: notes.current.find((n) => n.docId === NOTE_ID) }),
}));
vi.mock('@/hooks/useSheetMode', () => ({ useSheetMode: () => false }));
vi.mock('@/hooks/auth/useMissingPermissions', () => ({ useMissingPermissions: () => missingPermissions.current }));
vi.mock('@/hooks/usePublishToFeed', () => ({
    FEED_PERMISSION_MESSAGE: '',
    usePublishToFeed: () => ({ publish: vi.fn(), summary: '', isPublishing: false, isPublished: false, canPublish: true, permissionDeclined: false }),
}));
vi.mock('@/hooks/auth/useYouAuthAuthorization', () => ({ journalDriveRequest: {} }));
vi.mock('@/hooks/useContact', () => ({ useContact: () => ({ fetch: { data: undefined } }) }));
vi.mock('@/components/author/AuthorImage', () => ({ AuthorImage: () => null }));
vi.mock('@/lib/homebase/NotesDriveProvider', () => ({
    NotesDriveProvider: class { makeNotePublic = makeNotePublic; makeNotePrivate = makeNotePrivate; },
}));
vi.mock('@/lib/db', () => ({
    getSyncRecord: vi.fn(async () => syncRecord.current),
    getDocumentUpdates: vi.fn(async () => []),
}));
vi.mock('@/lib/yjs-utils', () => ({ extractMarkdownFromYjs: vi.fn() }));
vi.mock('sonner', () => ({ toast: { success: vi.fn(), error: vi.fn() } }));

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from 'sonner';
import ShareNoteDialog from '@/components/modals/ShareNoteDialog';

const NOTE_ID = 'note-1';
const DRIVE_URL = 'https://me.id/owner/apps/console/drives/alias_type';

const buttons = (label: string) => [...document.querySelectorAll('button')].filter((b) => b.textContent?.trim() === label);
const button = (label: string) => [...document.querySelectorAll('button')].find((b) => b.textContent?.includes(label));
// A row of "Who can open the note", by its name
const radio = (name: string) => [...document.querySelectorAll<HTMLInputElement>('input[type="radio"]')]
    .find((r) => document.getElementById(r.getAttribute('aria-labelledby')!)?.textContent === name)!;
const checkedRow = () => document.querySelector<HTMLInputElement>('input[type="radio"]:checked')?.value;
const pick = (name: string) => act(async () => { radio(name).click(); });
const text = () => document.body.textContent ?? '';

function idleAccess(overrides: Record<string, unknown> = {}) {
    return {
        owner: 'frodo.dotyou.cloud',
        entries: [],
        isShared: false,
        isDirty: false,
        isSaving: false,
        circles: [],
        circleName: (id: string) => id,
        query: '',
        setQuery: vi.fn(),
        candidates: [],
        setActiveIndex: vi.fn(),
        refusal: null,
        role: 'viewer',
        setPickedRole: vi.fn(),
        add: vi.fn(),
        setRole: vi.fn(),
        remove: vi.fn(),
        save: vi.fn(async () => ({ shared: true })),
        stopSharing: vi.fn(async () => true),
        discard: vi.fn(),
        requestRefused: [],
        ...overrides,
    };
}

describe('ShareNoteDialog', () => {
    let host: HTMLDivElement;
    let root: Root;
    const onClose = vi.fn();

    beforeEach(() => {
        vi.clearAllMocks();
        notes.current = [];
        missingPermissions.current = undefined;
        access.current = idleAccess();
        host = document.createElement('div');
        document.body.appendChild(host);
        root = createRoot(host);
    });

    afterEach(async () => {
        await act(async () => { root.unmount(); });
        host.remove();
    });

    async function open(props: Record<string, unknown> = {}) {
        await act(async () => {
            root.render(createElement(QueryClientProvider, { client: new QueryClient() },
                createElement(ShareNoteDialog, { isOpen: true, onClose, noteId: NOTE_ID, noteTitle: 'T', ...props })));
        });
    }

    async function clickMakePublic() {
        await open();
        await pick('Anyone with the link');
        await act(async () => { button('Make Note Public')?.click(); });
    }

    describe('make public', () => {
        it('pushes a not-yet-uploaded note first and publishes it by its new fileId', async () => {
            syncRecord.current = { remoteFileId: undefined };
            syncNote.mockImplementation(async () => { syncRecord.current = { remoteFileId: 'file-1' }; });

            await clickMakePublic();

            expect(syncNote).toHaveBeenCalledWith(NOTE_ID);
            expect(makeNotePublic).toHaveBeenCalledWith(NOTE_ID, 'file-1', expect.anything());
            expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ docId: NOTE_ID, isPublic: true }));
        });

        it('pushes the last edits of a note already on the server before publishing it', async () => {
            syncRecord.current = { remoteFileId: 'file-1' };
            const order: string[] = [];
            syncNote.mockImplementationOnce(async () => { order.push('push'); });
            makeNotePublic.mockImplementationOnce(async () => { order.push('publish'); return { versionTag: 'v2', previousVersionTag: 'v1' }; });

            await clickMakePublic();

            expect(order).toEqual(['push', 'publish']);
            expect(makeNotePublic).toHaveBeenCalledWith(NOTE_ID, 'file-1', expect.anything());
        });

        it('publishes a new note as indexable and persists the flag', async () => {
            syncRecord.current = { remoteFileId: 'file-1' };
            notes.current = [{ docId: NOTE_ID, metadata: {} }];

            await clickMakePublic();

            expect(makeNotePublic).toHaveBeenCalledWith(NOTE_ID, 'file-1', expect.objectContaining({ indexable: true }));
            expect(mutateAsync).toHaveBeenCalledWith({ docId: NOTE_ID, shareIndexable: true });
        });

        it('keeps a stored opt-out when republishing', async () => {
            syncRecord.current = { remoteFileId: 'file-1' };
            notes.current = [{ docId: NOTE_ID, metadata: { shareIndexable: false } }];

            await clickMakePublic();

            expect((makeNotePublic.mock.calls as unknown[][])[0][2]).not.toHaveProperty('indexable');
            expect(mutateAsync).not.toHaveBeenCalled();
        });

        it('asks once before making a note shared with people public, and stops sharing first', async () => {
            syncRecord.current = { remoteFileId: 'file-1' };
            access.current = idleAccess({ isShared: true });

            await clickMakePublic();
            expect(makeNotePublic).not.toHaveBeenCalled();
            expect(document.body.textContent).toContain('Make the note public?');

            await act(async () => { buttons('Make public')[0]?.click(); });
            expect(access.current.stopSharing).toHaveBeenCalledTimes(1);
            expect(makeNotePublic).toHaveBeenCalledWith(NOTE_ID, 'file-1', expect.anything());
        });

        it('stays restricted when stopping the people share failed', async () => {
            access.current = idleAccess({ isShared: true, stopSharing: vi.fn(async () => false) });

            await clickMakePublic();
            await act(async () => { buttons('Make public')[0]?.click(); });

            expect(makeNotePublic).not.toHaveBeenCalled();
        });
    });

    describe('private linked notes', () => {
        beforeEach(() => {
            syncRecord.current = { remoteFileId: 'file-1' };
            notes.current = [
                { docId: NOTE_ID, title: 'A', metadata: { shareIndexable: true, linkedNoteIds: ['b', 'c'] } },
                { docId: 'b', title: 'Private B', metadata: { shareIndexable: true } },
                { docId: 'c', title: 'Public C', metadata: { shareIndexable: true, isPublic: true } },
            ] as never;
        });

        it('asks first and lists only the private linked notes', async () => {
            await clickMakePublic();

            expect(makeNotePublic).not.toHaveBeenCalled();
            expect(document.body.textContent).toContain('links to 1 private note');
            expect(document.body.textContent).toContain('Private B');
            expect(document.body.textContent).not.toContain('Public C');
        });

        it('makes the note and the listed notes public with one toast', async () => {
            await clickMakePublic();
            await act(async () => { button('Make these public too')?.click(); });

            expect(makeNotePublic.mock.calls.map((c) => (c as unknown[])[0])).toEqual([NOTE_ID, 'b']);
            expect(toast.success).toHaveBeenCalledTimes(1);
        });

        it('makes only the note public on Continue anyway', async () => {
            await clickMakePublic();
            await act(async () => { button('Continue anyway')?.click(); });

            expect(makeNotePublic.mock.calls.map((c) => (c as unknown[])[0])).toEqual([NOTE_ID]);
        });
    });

    describe('people', () => {
        const PERSON = { kind: 'person', id: 'sam.id', role: 'viewer' };

        it('saves the changes on Done and closes', async () => {
            access.current = idleAccess({ isDirty: true, entries: [PERSON] });
            await open();

            await act(async () => { buttons('Save')[0]?.click(); });

            expect(access.current.save).toHaveBeenCalledTimes(1);
            expect(onClose).toHaveBeenCalledTimes(1);
        });

        it('stays open when the save failed', async () => {
            access.current = idleAccess({ isDirty: true, entries: [PERSON], save: vi.fn(async () => ({ shared: false })) });
            await open();

            await act(async () => { buttons('Save')[0]?.click(); });

            expect(onClose).not.toHaveBeenCalled();
        });

        it('stays open with the read-only notice and the drive settings link', async () => {
            access.current = idleAccess({
                isDirty: true,
                entries: [PERSON],
                save: vi.fn(async () => ({ shared: true, readOnlyDriveUrl: DRIVE_URL })),
            });
            await open();

            await act(async () => { buttons('Save')[0]?.click(); });

            expect(onClose).not.toHaveBeenCalled();
            expect(document.body.textContent).toContain("People you share with can read this note but can't edit it yet.");
            const link = document.querySelector<HTMLAnchorElement>('a[aria-label^="Open drive settings"]');
            expect(link?.href).toBe(DRIVE_URL);
            await act(async () => { buttons('Done')[0]?.click(); });
            expect(onClose).toHaveBeenCalledTimes(1);
        });

        it('asks once before sharing a public note with people', async () => {
            notes.current = [{ docId: NOTE_ID, metadata: { isPublic: true } }];
            access.current = idleAccess({ isDirty: true, entries: [PERSON] });
            await open();
            await pick('People you choose');
            expect(document.body.textContent).toContain('Switching here turns off the public link.');

            await act(async () => { buttons('Save')[0]?.click(); });
            expect(access.current.save).not.toHaveBeenCalled();
            expect(document.body.textContent).toContain('Share with people?');

            await act(async () => { buttons('Share')[0]?.click(); });
            expect(access.current.save).toHaveBeenCalledTimes(1);
        });

        it('stops sharing with everyone from Only you, after saying who loses access and one confirm', async () => {
            notes.current = [{ docId: NOTE_ID, metadata: { isCollaborative: true, odinIds: ['sam.id'] } }];
            access.current = idleAccess({ isShared: true, entries: [PERSON] });
            await open();
            expect(buttons('Stop sharing')).toHaveLength(0);

            await pick('Only you');
            expect(document.body.textContent).toContain('Switching here removes sam.id.');
            await act(async () => { buttons('Stop sharing')[0]?.click(); });
            expect(access.current.stopSharing).not.toHaveBeenCalled();
            expect(document.body.textContent).toContain('The note stays in its folder.');

            // The confirm dialog's button comes after the row's
            await act(async () => { buttons('Stop sharing').at(-1)?.click(); });
            expect(access.current.stopSharing).toHaveBeenCalledTimes(1);
        });

        it('has no Stop sharing for a note that is not shared', async () => {
            await open();

            expect(buttons('Stop sharing')).toHaveLength(0);
        });

        it('replaces the picker with the reason in a shared folder', async () => {
            await open({ inSharedFolder: true });

            expect(document.body.textContent).toContain('This note is in a shared folder, so it is public.');
            expect(document.querySelector('#share-search')).toBeNull();
        });

        it('lists the owner and each entry with a role menu', async () => {
            access.current = idleAccess({
                isShared: true,
                entries: [{ kind: 'circle', id: 'c1', role: 'editor' }, PERSON],
                circleName: () => 'Friends',
                personEditorRefusal: 'turn on private notes first',
            });
            await open();

            const list = document.querySelector('ul[aria-label="People with access"]');
            expect(list?.textContent).toContain('Owner');
            const circleRole = document.querySelector<HTMLSelectElement>('select[aria-label="Role for Friends"]');
            expect(circleRole?.value).toBe('editor');
            const personRole = document.querySelector<HTMLSelectElement>('select[aria-label="Role for sam.id"]');
            expect(personRole?.value).toBe('viewer');
            const personEditor = personRole?.querySelector<HTMLOptionElement>('option[value="editor"]');
            expect(personEditor?.disabled).toBe(true);
            expect(personEditor?.textContent).toContain('turn on private notes first');
        });
    });

    describe('restricted link (#1002)', () => {
        it('copies the note\'s share link while the note is restricted', async () => {
            const writeText = vi.fn(async () => {});
            Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
            access.current = idleAccess({ isShared: true, entries: [{ kind: 'person', id: 'sam.id', role: 'viewer' }] });
            await open();

            await act(async () => { buttons('Copy link for them')[0]?.click(); });

            expect(writeText).toHaveBeenCalledWith(`${window.location.origin}/share/frodo.dotyou.cloud/${NOTE_ID}`);
            expect(buttons('Copied')).toHaveLength(1);
        });

        it('hides Copy link for them while only the owner has access, and shows it for a person', async () => {
            await open();
            await pick('People you choose');
            expect(buttons('Copy link for them')).toHaveLength(0);

            access.current = idleAccess({ isShared: true, entries: [{ kind: 'person', id: 'sam.id', role: 'viewer' }] });
            await open();
            expect(buttons('Copy link for them')).toHaveLength(1);

            access.current = idleAccess({ isDirty: true, entries: [] });
            await open();
            expect(buttons('Copy link for them')).toHaveLength(0);
        });

        it('keeps Copy link when the note is public', async () => {
            notes.current = [{ docId: NOTE_ID, metadata: { isPublic: true } }];
            await open();
            expect(buttons('Copy link')).toHaveLength(1);
        });
    });

    describe('who can open the note (#1593)', () => {
        it('checks the row of who can open the note now: only you, people, or anyone with the link', async () => {
            await open();
            expect(checkedRow()).toBe('private');
            expect(text()).toContain('Only you can open “T”.');

            notes.current = [{ docId: NOTE_ID, metadata: { isCollaborative: true, odinIds: ['sam.id'] } }];
            access.current = idleAccess({ isShared: true, entries: [{ kind: 'person', id: 'sam.id', role: 'viewer' }] });
            await open();
            expect(checkedRow()).toBe('people');
            expect(text()).toContain('You and sam.id can open “T”.');

            notes.current = [{ docId: NOTE_ID, metadata: { isPublic: true } }];
            access.current = idleAccess();
            await open();
            expect(checkedRow()).toBe('public');
            expect(text()).toContain('Anyone with the link can view “T”.');
        });

        it('says what switching from people removes, and changes nothing until confirmed', async () => {
            notes.current = [{ docId: NOTE_ID, metadata: { isCollaborative: true, odinIds: ['sam.id'] } }];
            access.current = idleAccess({ isShared: true, entries: [{ kind: 'person', id: 'sam.id', role: 'viewer' }] });
            await open();
            // Shown on the other rows before one is picked
            expect(text()).toContain('Switching here removes sam.id.');

            await pick('Anyone with the link');
            expect(checkedRow()).toBe('public');
            expect(access.current.discard).toHaveBeenCalled();
            expect(access.current.stopSharing).not.toHaveBeenCalled();
            expect(makeNotePublic).not.toHaveBeenCalled();
        });

        it('shows the link and its preview only once the note is public', async () => {
            await open();
            await pick('Anyone with the link');
            expect(document.querySelector('input[aria-label="Public link"]')).toBeNull();
            expect(text()).not.toContain('Show on my public page');
            expect(button('Make Note Public')).toBeDefined();

            notes.current = [{ docId: NOTE_ID, metadata: { isPublic: true } }];
            await open();
            expect(document.querySelector<HTMLInputElement>('input[aria-label="Public link"]')?.value)
                .toBe(`${window.location.origin}/share/frodo.dotyou.cloud/${NOTE_ID}`);
            expect(text()).toContain('Show on my public page');
            expect(button('Make Note Public')).toBeUndefined();
        });

        it('goes back to who can open it now on Cancel', async () => {
            await open();
            await pick('Anyone with the link');
            await act(async () => { buttons('Cancel')[0]?.click(); });

            expect(checkedRow()).toBe('private');
            expect(button('Make Note Public')).toBeUndefined();
        });

        it('turns the public link off from Only you', async () => {
            syncRecord.current = { remoteFileId: 'file-1' };
            notes.current = [{ docId: NOTE_ID, metadata: { isPublic: true } }];
            await open();

            await pick('Only you');
            expect(text()).toContain('Switching here turns off the public link.');
            expect(makeNotePrivate).not.toHaveBeenCalled();
            await act(async () => { buttons('Stop sharing')[0]?.click(); });

            expect(makeNotePrivate).toHaveBeenCalledWith(NOTE_ID, 'file-1');
            expect(mutate).toHaveBeenCalledWith(expect.objectContaining({ docId: NOTE_ID, isPublic: false }));
        });

        it('asks for the grant on the people row while Journal lacks the permissions', async () => {
            missingPermissions.current = { url: 'https://frodo.dotyou.cloud/owner/appupdate' };
            await open();

            expect(radio('People you choose').disabled).toBe(true);
            expect(text()).toContain('needs additional permissions to share notes with people.');
            expect(document.querySelector<HTMLAnchorElement>('a[aria-label^="Grant Permissions"]')?.href)
                .toBe('https://frodo.dotyou.cloud/owner/appupdate');
        });
    });
});

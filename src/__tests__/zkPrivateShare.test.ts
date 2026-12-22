/**
 * #1542: a note on the zero-knowledge drive is shared through Private Share. The owner shares it
 * with each person through their own circle (editors with Write), seals that circle's key to them and
 * withdraws every other share; a member reads it over peer from the owner's zero-knowledge drive and
 * patches it through the share. A note on the journal drive keeps the ACL model (mixed versions).
 * The SDK calls are stubbed; the provider is real.
 */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import { DrivePermissionType, SecurityGroupType } from '@homebase-id/js-lib/core';
import { fakeDotYouClient } from './fakes';

const sdk = vi.hoisted(() => ({
    getFileHeaderByUniqueId: vi.fn(),
    patchFile: vi.fn(),
    deleteFile: vi.fn(),
    shareFiles: vi.fn(),
    withdrawShare: vi.fn(),
    getShares: vi.fn(),
    personalCircle: vi.fn(),
    enrollPrivate: vi.fn(),
    sealCircleKeyToMembers: vi.fn(),
    getUnsealedCircleMembers: vi.fn(),
    decryptKeyHeaderOverPeer: vi.fn(),
    getContentFromHeaderOrPayload: vi.fn(),
    getFileHeaderOverPeerByUniqueId: vi.fn(),
    getPayloadBytesOverPeer: vi.fn(),
    getContentFromHeaderOrPayloadOverPeer: vi.fn(),
}));
vi.mock('@homebase-id/js-lib/core', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@homebase-id/js-lib/core')>()),
    getFileHeaderByUniqueId: sdk.getFileHeaderByUniqueId,
    // By fileId: nothing, so the provider falls back to the uniqueId lookup
    getFileHeader: async () => null,
    patchFile: sdk.patchFile,
    deleteFile: sdk.deleteFile,
    shareFiles: sdk.shareFiles,
    withdrawShare: sdk.withdrawShare,
    getShares: sdk.getShares,
    sealCircleKeyToMembers: sdk.sealCircleKeyToMembers,
    getUnsealedCircleMembers: sdk.getUnsealedCircleMembers,
    decryptKeyHeaderOverPeer: sdk.decryptKeyHeaderOverPeer,
    getContentFromHeaderOrPayload: sdk.getContentFromHeaderOrPayload,
}));
vi.mock('@homebase-id/js-lib/peer', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@homebase-id/js-lib/peer')>()),
    getFileHeaderOverPeerByUniqueId: sdk.getFileHeaderOverPeerByUniqueId,
    getPayloadBytesOverPeer: sdk.getPayloadBytesOverPeer,
    getContentFromHeaderOrPayloadOverPeer: sdk.getContentFromHeaderOrPayloadOverPeer,
}));
vi.mock('@/lib/homebase/ShareCircleProvider', () => ({
    ShareCircleProvider: class { personalCircle = sdk.personalCircle; enrollPrivate = sdk.enrollPrivate; },
}));
vi.mock('@/lib/homebase/InvitationDriveProvider', () => ({
    InvitationDriveProvider: class { deleteInvitation = vi.fn(); },
}));

import { NotesDriveProvider } from '@/lib/homebase/NotesDriveProvider';
import {
    JOURNAL_APP_SLUG,
    JOURNAL_DRIVE,
    JOURNAL_PRIVATE_DRIVE,
    JOURNAL_PRIVATE_DRIVE_SLUG,
} from '@/lib/homebase/config';
import type { DocumentMetadata } from '@/types';
import { serializeKeyHeader } from '@/lib/utils';

const NOTE_ID = '15421542-1542-4154-8154-000000000001';
const HOST = 'me.dotyou.cloud';
const OWNER = 'frodo.dotyou.cloud';
const client = fakeDotYouClient(HOST);
const ZK_KEY_HEADER = { encryptionVersion: 1, type: 13, iv: 'aXY=', encryptedAesKey: 'aXY=' };
const SHARE_KEY_HEADER = { iv: new Uint8Array(16), aesKey: new Uint8Array(32) };
const OWNER_ONLY = { requiredSecurityGroup: SecurityGroupType.Owner };

const header = (content: object) => ({
    fileId: 'file-1',
    sharedSecretEncryptedKeyHeader: ZK_KEY_HEADER,
    fileMetadata: {
        versionTag: 'v1',
        isEncrypted: true,
        updated: 1,
        appData: { uniqueId: NOTE_ID, groupId: 'folder-1', userDate: 1, content: JSON.stringify({ title: 'Shared', ...content }) },
    },
    serverMetadata: { accessControlList: OWNER_ONLY },
});

const metadata = (extra: Partial<DocumentMetadata> = {}) =>
    ({ title: 'Shared', folderId: 'folder-1', tags: [], timestamps: { created: '2026-12-01T00:00:00.000Z', modified: '2026-12-01T00:00:00.000Z' }, ...extra }) as DocumentMetadata;

const share = { circleIds: ['editors'], odinIds: [], recipients: ['sam.id'], viewerCircleIds: ['viewers'], viewerRecipients: ['pip.id'], folderId: 'folder-1' };

const lastPatch = () => {
    const [, keyHeader, instructions, uploadMetadata, , , , , options] = sdk.patchFile.mock.calls.at(-1)!;
    return { keyHeader, instructions, uploadMetadata, options };
};

beforeEach(() => {
    vi.clearAllMocks();
    sdk.patchFile.mockResolvedValue({ newVersionTag: 'v2' });
    sdk.getUnsealedCircleMembers.mockResolvedValue([]);
    sdk.sealCircleKeyToMembers.mockResolvedValue([]);
    sdk.decryptKeyHeaderOverPeer.mockResolvedValue(SHARE_KEY_HEADER);
    sdk.getShares.mockResolvedValue([]);
    sdk.personalCircle.mockImplementation(async (odinId: string) => `circle-of-${odinId}`);
});

describe('owner: sharing a note on the zero-knowledge drive', () => {
    const zk = () => new NotesDriveProvider(client, JOURNAL_PRIVATE_DRIVE);

    it('keeps the ACL Owner, shares with each person through their own circle, editors with Write, and seals each key', async () => {
        const file = header({});
        sdk.getFileHeaderByUniqueId.mockResolvedValue(file);

        await zk().makeNoteCollaborative(NOTE_ID, { ...share, odinIds: ['ann.id'] }, HOST);

        expect(lastPatch().uploadMetadata.accessControlList).toEqual(OWNER_ONLY);
        // Never the owner's own circles, which the server refuses to share with
        expect(sdk.shareFiles.mock.calls.map((call) => [call[3], call[4]])).toEqual([
            ['circle-of-sam.id', DrivePermissionType.Read | DrivePermissionType.Write],
            ['circle-of-ann.id', DrivePermissionType.Read],
            ['circle-of-pip.id', DrivePermissionType.Read],
        ]);
        expect(sdk.shareFiles).toHaveBeenCalledWith(client, JOURNAL_PRIVATE_DRIVE, [file], 'circle-of-sam.id', expect.any(Number));
        expect(sdk.sealCircleKeyToMembers).toHaveBeenCalledWith(client, 'circle-of-sam.id', JOURNAL_APP_SLUG, JOURNAL_PRIVATE_DRIVE_SLUG);
        expect(sdk.sealCircleKeyToMembers).toHaveBeenCalledTimes(3);
        expect(sdk.withdrawShare).not.toHaveBeenCalled();
    });

    it('gives the people the private drive\'s circles before any share, which the server needs first', async () => {
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({}));

        await zk().makeNoteCollaborative(NOTE_ID, share, HOST);

        expect(sdk.enrollPrivate).toHaveBeenCalledWith(['sam.id'], ['pip.id']);
        expect(sdk.enrollPrivate.mock.invocationCallOrder[0]).toBeLessThan(sdk.shareFiles.mock.invocationCallOrder[0]);
    });

    it('shares with someone who edits and views once, with Write, and never with the owner', async () => {
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({}));

        await zk().makeNoteCollaborative(NOTE_ID, { ...share, recipients: ['sam.id', HOST], odinIds: ['sam.id'], viewerRecipients: [] }, HOST);

        expect(sdk.shareFiles.mock.calls.map((call) => [call[3], call[4]])).toEqual([
            ['circle-of-sam.id', DrivePermissionType.Read | DrivePermissionType.Write],
        ]);
    });

    it('withdraws every other share of the file', async () => {
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({ isCollaborative: true }));
        sdk.getShares.mockResolvedValue([{ circleId: 'circle-of-sam.id' }, { circleId: 'circle-of-gone.id' }]);

        await zk().makeNoteCollaborative(NOTE_ID, share, HOST);

        expect(sdk.withdrawShare).toHaveBeenCalledTimes(1);
        expect(sdk.withdrawShare).toHaveBeenCalledWith(client, JOURNAL_PRIVATE_DRIVE, 'file-1', 'circle-of-gone.id');
    });

    it('returns the people the key could not be sealed to yet, and those it could not share with', async () => {
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({}));
        sdk.getUnsealedCircleMembers.mockImplementation(async (_c: unknown, circleId: string) =>
            circleId === 'circle-of-pip.id' ? ['pip.id'] : []);
        // sam.id, the first
        sdk.shareFiles.mockRejectedValueOnce(new Error('refused'));

        const { unsealed, failed } = await zk().makeNoteCollaborative(NOTE_ID, share, HOST);

        expect(unsealed).toEqual(['pip.id']);
        expect(failed).toEqual(['sam.id']);
        expect(sdk.getUnsealedCircleMembers.mock.invocationCallOrder[0])
            .toBeGreaterThan(sdk.sealCircleKeyToMembers.mock.invocationCallOrder[0]);
    });

    it('deletes the public copy of a public note it shares', async () => {
        sdk.getFileHeaderByUniqueId.mockImplementation(async (_c: unknown, drive: { alias: string }) =>
            drive.alias === JOURNAL_DRIVE.alias ? { fileId: 'public-copy' } : header({ isPublic: true }));

        await zk().makeNoteCollaborative(NOTE_ID, share, HOST);

        expect(JSON.parse(lastPatch().uploadMetadata.appData.content)).toMatchObject({ isPublic: false, isCollaborative: true });
        expect(sdk.deleteFile).toHaveBeenCalledWith(client, JOURNAL_DRIVE, 'public-copy');
    });

    it('withdraws every share on revoke, and keeps the ACL Owner', async () => {
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({ isCollaborative: true, circleIds: ['editors'], recipients: ['sam.id'] }));
        sdk.getShares.mockResolvedValue([{ circleId: 'circle-of-sam.id' }, { circleId: 'circle-of-pip.id' }]);

        await zk().revokeNoteCollaboration(NOTE_ID, HOST, ['sam.id'], 'folder-1');

        expect(lastPatch().uploadMetadata.accessControlList).toEqual(OWNER_ONLY);
        expect(sdk.withdrawShare).toHaveBeenCalledWith(client, JOURNAL_PRIVATE_DRIVE, 'file-1', 'circle-of-sam.id');
        expect(sdk.withdrawShare).toHaveBeenCalledWith(client, JOURNAL_PRIVATE_DRIVE, 'file-1', 'circle-of-pip.id');
    });

    it('pushes an edit of a shared note with the ACL still Owner', async () => {
        await zk().updateNote(NOTE_ID, 'file-1', 'v1', metadata({ isCollaborative: true, circleIds: ['editors'] }), HOST, undefined, undefined, ZK_KEY_HEADER as never);

        expect(lastPatch().uploadMetadata.accessControlList).toEqual(OWNER_ONLY);
    });
});

describe('owner: sharing a note on the journal drive (mixed versions)', () => {
    it('shares through the ACL, with no Private Share calls', async () => {
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({}));

        const { unsealed } = await new NotesDriveProvider(client).makeNoteCollaborative(NOTE_ID, share, HOST);

        expect(unsealed).toBeUndefined();
        expect(lastPatch().uploadMetadata.accessControlList).toEqual({
            requiredSecurityGroup: SecurityGroupType.Connected,
            circleIdList: ['editors', 'viewers'],
        });
        expect(sdk.shareFiles).not.toHaveBeenCalled();
        expect(sdk.personalCircle).not.toHaveBeenCalled();
        expect(sdk.sealCircleKeyToMembers).not.toHaveBeenCalled();
    });

    it('withdraws nothing on revoke', async () => {
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({ isCollaborative: true, circleIds: ['editors'] }));

        await new NotesDriveProvider(client).revokeNoteCollaboration(NOTE_ID, HOST, ['sam.id'], 'folder-1');

        expect(sdk.withdrawShare).not.toHaveBeenCalled();
    });
});

describe('member: a note shared with the host', () => {
    it('reads the header and the content from the owner\'s drive of the provider', async () => {
        sdk.getFileHeaderOverPeerByUniqueId.mockResolvedValue(null);
        sdk.getPayloadBytesOverPeer.mockResolvedValue(null);

        await new NotesDriveProvider(client, JOURNAL_PRIVATE_DRIVE).getNote(NOTE_ID, OWNER);
        await new NotesDriveProvider(client, JOURNAL_PRIVATE_DRIVE).getNotePayload('file-1', OWNER);
        await new NotesDriveProvider(client).getNote(NOTE_ID, OWNER);

        expect(sdk.getFileHeaderOverPeerByUniqueId.mock.calls.map((call) => call[2])).toEqual([JOURNAL_PRIVATE_DRIVE, JOURNAL_DRIVE]);
        expect(sdk.getPayloadBytesOverPeer.mock.calls[0][2]).toEqual(JOURNAL_PRIVATE_DRIVE);
    });

    it('opens the content of a zero-knowledge note over peer, through its share', async () => {
        const file = header({}) as never;
        sdk.getContentFromHeaderOrPayloadOverPeer.mockResolvedValue({ title: 'Shared' });

        const content = await new NotesDriveProvider(client, JOURNAL_PRIVATE_DRIVE).dsrToContent(file, true, OWNER);

        expect(content).toEqual({ title: 'Shared' });
        expect(sdk.getContentFromHeaderOrPayloadOverPeer).toHaveBeenCalledWith(client, OWNER, JOURNAL_PRIVATE_DRIVE, file, true);
        expect(sdk.getContentFromHeaderOrPayload).not.toHaveBeenCalled();
    });

    it('opens the content of a journal-drive note as before', async () => {
        sdk.getContentFromHeaderOrPayload.mockResolvedValue({ title: 'Shared' });

        await new NotesDriveProvider(client).dsrToContent(header({}) as never, true, OWNER);

        expect(sdk.getContentFromHeaderOrPayloadOverPeer).not.toHaveBeenCalled();
    });

    it('patches a zero-knowledge note through its share: the key opened with the circle key, kept by the patch', async () => {
        const peerHeader = { ...header({}), shares: [{ circleId: 'editors' }] };
        sdk.getFileHeaderOverPeerByUniqueId.mockResolvedValue(peerHeader);

        await new NotesDriveProvider(client, JOURNAL_PRIVATE_DRIVE).updateNote(
            NOTE_ID, 'file-1', 'v1', metadata({ isCollaborative: true, circleIds: ['editors'] }), OWNER, 'gtid-1', new Uint8Array([1]), ZK_KEY_HEADER as never,
        );

        expect(sdk.getFileHeaderOverPeerByUniqueId).toHaveBeenCalledWith(client, OWNER, JOURNAL_PRIVATE_DRIVE, NOTE_ID, { decrypt: false });
        expect(sdk.decryptKeyHeaderOverPeer).toHaveBeenCalledWith(client, OWNER, JOURNAL_PRIVATE_DRIVE, peerHeader);
        const { keyHeader, instructions, uploadMetadata, options } = lastPatch();
        expect(keyHeader).toBe(SHARE_KEY_HEADER);
        expect(options).toEqual({ throughShare: true });
        expect(instructions).toMatchObject({ locale: 'peer', file: { globalTransitId: 'gtid-1', targetDrive: JOURNAL_PRIVATE_DRIVE }, recipients: [OWNER] });
        expect(uploadMetadata.accessControlList).toEqual(OWNER_ONLY);
    });

    it('patches a journal-drive note with its cached key header, as before', async () => {
        await new NotesDriveProvider(client).updateNote(
            NOTE_ID, 'file-1', 'v1', metadata({ isCollaborative: true, circleIds: ['editors'] }), OWNER, 'gtid-1', new Uint8Array([1]), ZK_KEY_HEADER as never,
        );

        expect(sdk.decryptKeyHeaderOverPeer).not.toHaveBeenCalled();
        const { keyHeader, instructions, options } = lastPatch();
        expect(keyHeader).toBe(ZK_KEY_HEADER);
        expect(options).toBeUndefined();
        expect(instructions).toMatchObject({ file: { targetDrive: JOURNAL_DRIVE } });
    });
});

describe('member: key headers kept in the sync record', () => {
    it('never stores an opened key header, which a peer websocket notification carries', () => {
        expect(serializeKeyHeader(SHARE_KEY_HEADER as never)).toBeUndefined();
        expect(serializeKeyHeader(ZK_KEY_HEADER as never)).toContain('encryptedAesKey');
    });
});

describe('owner: a person named on a private note (#1656)', () => {
    const zk = () => new NotesDriveProvider(client, JOURNAL_PRIVATE_DRIVE);
    const nobody = { circleIds: [], odinIds: [], recipients: [], folderId: 'folder-1' };
    const permissions = () => sdk.shareFiles.mock.calls.map((call) => [call[3], call[4]]);

    it('reads and writes through their own circle as an editor, only reads as a viewer', async () => {
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({}));

        await zk().makeNoteCollaborative(NOTE_ID, { ...nobody, editorOdinIds: ['sam.id'], recipients: ['sam.id'], odinIds: ['pip.id'] }, HOST);

        expect(permissions()).toEqual([
            ['circle-of-sam.id', DrivePermissionType.Read | DrivePermissionType.Write],
            ['circle-of-pip.id', DrivePermissionType.Read],
        ]);
        expect(lastPatch().uploadMetadata.accessControlList).toEqual(OWNER_ONLY);
        expect(JSON.parse(lastPatch().uploadMetadata.appData.content)).toMatchObject({ editorOdinIds: ['sam.id'], recipients: ['sam.id'], odinIds: ['pip.id'] });
    });

    it('changed from Editor to Viewer keeps Read only, and is no longer stored as an editor', async () => {
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({ isCollaborative: true, editorOdinIds: ['sam.id'], recipients: ['sam.id'] }));
        sdk.getShares.mockResolvedValue([{ circleId: 'circle-of-sam.id' }]);

        await zk().makeNoteCollaborative(NOTE_ID, { ...nobody, odinIds: ['sam.id'] }, HOST);

        expect(permissions()).toEqual([['circle-of-sam.id', DrivePermissionType.Read]]);
        const content = JSON.parse(lastPatch().uploadMetadata.appData.content);
        expect(content).toMatchObject({ odinIds: ['sam.id'], recipients: [] });
        expect(content).not.toHaveProperty('editorOdinIds');
    });

    it('loses the whole share when the change to Viewer fails, rather than keep Write', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({ isCollaborative: true, editorOdinIds: ['sam.id'], recipients: ['sam.id'] }));
        sdk.getShares.mockResolvedValue([{ circleId: 'circle-of-sam.id' }]);
        sdk.shareFiles.mockRejectedValueOnce(new Error('refused'));

        await zk().makeNoteCollaborative(NOTE_ID, { ...nobody, odinIds: ['sam.id'] }, HOST);

        expect(sdk.withdrawShare).toHaveBeenCalledWith(client, JOURNAL_PRIVATE_DRIVE, 'file-1', 'circle-of-sam.id');
    });

    it('removed, has their share withdrawn; so has everyone on Stop sharing', async () => {
        sdk.getFileHeaderByUniqueId.mockResolvedValue(header({ isCollaborative: true, editorOdinIds: ['sam.id'], recipients: ['sam.id'] }));
        sdk.getShares.mockResolvedValue([{ circleId: 'circle-of-sam.id' }]);

        await zk().makeNoteCollaborative(NOTE_ID, { ...nobody, odinIds: ['pip.id'] }, HOST);
        expect(sdk.withdrawShare).toHaveBeenCalledWith(client, JOURNAL_PRIVATE_DRIVE, 'file-1', 'circle-of-sam.id');

        sdk.withdrawShare.mockClear();
        await zk().revokeNoteCollaboration(NOTE_ID, HOST, ['sam.id'], 'folder-1');
        expect(sdk.withdrawShare).toHaveBeenCalledWith(client, JOURNAL_PRIVATE_DRIVE, 'file-1', 'circle-of-sam.id');
        expect(JSON.parse(lastPatch().uploadMetadata.appData.content)).not.toHaveProperty('editorOdinIds');
    });
});

/**
 * #1554: a member's copy of a note shared through Private Share had no circles, and its next save
 * took them off the owner's note. The member read the owner's header undecrypted, for dsrToContent
 * to open over peer, but js-lib's getFileHeaderOverPeerByUniqueId parses the content even then:
 * the ciphertext became {}, and the copy kept nothing of the owner's metadata.
 * js-lib is real here; only the owner's server answer is faked.
 */
import { describe, it, expect } from 'vitest';
import type { DotYouClient } from '@homebase-id/js-lib/core';
import { NotesDriveProvider } from '@/lib/homebase/NotesDriveProvider';
import { JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE } from '@/lib/homebase/config';

const NOTE_ID = '15541554-1554-4155-8155-000000000001';
const OWNER = 'frodo.dotyou.cloud';
const CIPHERTEXT = '/gDjGDs/pap5Z6ue9xIuZKeQJ3TfgEQcSaZd05OqrMmLZkTZLtGJWegnJ5ubd0JJptqu==';

function ownerServer(): DotYouClient {
    const header = {
        fileId: 'file-1',
        sharedSecretEncryptedKeyHeader: { encryptionVersion: 1, type: 14, iv: 'aXY=', encryptedAesKey: 'aXY=' },
        fileMetadata: { versionTag: 'v1', isEncrypted: true, updated: 1, appData: { uniqueId: NOTE_ID, content: CIPHERTEXT } },
    };
    return {
        getHostIdentity: () => 'sam.dotyou.cloud',
        createAxiosClient: () => ({ get: async () => ({ data: structuredClone(header) }) }),
    } as unknown as DotYouClient;
}

describe('a note read over peer without decrypting (#1554)', () => {
    it.each([['zero-knowledge', JOURNAL_PRIVATE_DRIVE], ['journal', JOURNAL_DRIVE]])('keeps its content as sent, on the %s drive', async (_, drive) => {
        const note = await new NotesDriveProvider(ownerServer(), drive).getNote(NOTE_ID, OWNER, { decrypt: false });

        expect(note?.fileMetadata.appData.content).toBe(CIPHERTEXT);
        expect(note?.fileId).toBe('file-1');
    });
});

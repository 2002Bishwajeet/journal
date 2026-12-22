/** #1559: get_note records the read (note id only) without ever failing or waiting on the log. */
import { describe, it, expect, beforeEach, vi } from 'vitest';
import type { McpCredentials } from '../../mcp/credentials';
import * as Y from 'yjs';
import { createDoc } from '@/lib/agent/editEngine';
import { setBlockState } from '@/lib/liveBlockState';

const { recordReads, getNotePayload } = vi.hoisted(() => ({ recordReads: vi.fn(), getNotePayload: vi.fn() }));

vi.mock('../../mcp/client', () => ({ createClient: () => ({}) }));
vi.mock('@homebase-id/js-lib/core', async (orig) => ({
    ...(await orig<object>()),
    getSecurityContext: async () => ({ permissionContext: { permissionGroups: [] } }),
}));
vi.mock('@/lib/homebase/ConnectorDriveProvider', () => ({
    ConnectorDriveProvider: class {
        async loadIndex() {
            return { index: { version: 1, folders: [], notes: {} } };
        }
        recordReads = recordReads;
    },
}));
vi.mock('@/lib/homebase/NotesDriveProvider', () => ({
    NotesDriveProvider: class {
        async getNote(id: string) {
            if (id !== 'n1') return null;
            return {
                fileId: 'f1',
                fileMetadata: { created: 0, updated: 0, versionTag: 'v1', appData: { uniqueId: 'n1', groupId: 'F1', archivalStatus: 0 } },
            };
        }
        async dsrToContent() {
            return { title: 'T', tags: [], excludeFromAI: false };
        }
        getNotePayload = getNotePayload;
    },
}));

beforeEach(() => {
    recordReads.mockReset();
    getNotePayload.mockReset().mockResolvedValue(null);
});

async function deps() {
    const { createDriveDeps } = await import('../../mcp/drive');
    return createDriveDeps({} as McpCredentials);
}

describe('get_note read log (#1559)', () => {
    it('records exactly the note id it read', async () => {
        recordReads.mockResolvedValue(undefined);
        expect((await (await deps()).getNote('n1'))?.summary.id).toBe('n1');
        expect(recordReads).toHaveBeenCalledExactlyOnceWith(['n1']);
    });

    it('records nothing for a note it could not read', async () => {
        expect(await (await deps()).getNote('missing')).toBeNull();
        expect(recordReads).not.toHaveBeenCalled();
    });

    it('never fails a read when the log can not be written', async () => {
        recordReads.mockRejectedValue(new Error('no write'));
        expect((await (await deps()).getNote('n1'))?.summary.id).toBe('n1');
    });

    it('never waits for the log', async () => {
        recordReads.mockReturnValue(new Promise(() => {}));
        expect((await (await deps()).getNote('n1'))?.summary.id).toBe('n1');
    });
});

describe('get_note saved state (#1625)', () => {
    it("reads it from the note's stored Yjs doc, only for blocks still in the note (#1628)", async () => {
        recordReads.mockResolvedValue(undefined);
        const doc = createDoc('```html id=k3f9\n<input>\n```');
        setBlockState(doc, 'gone1234', '1');
        setBlockState(doc, 'k3f9', '{"count":2}');
        getNotePayload.mockResolvedValue(Y.encodeStateAsUpdate(doc));
        expect((await (await deps()).getNote('n1'))?.blockStates).toEqual({ k3f9: '{"count":2}' });
    });
});

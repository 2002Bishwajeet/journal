/** #1543: the MCP server reads only the connector drive, and each copy's access from the app's index. */
import { describe, it, expect, vi } from 'vitest';
import type { McpCredentials } from '../../mcp/credentials';
import { noteAccess } from '@/lib/agent/tools/read';
import type { ConnectorIndex } from '@/lib/agent/connector';

const drives = vi.hoisted(() => [] as unknown[]);

const file = (uniqueId: string, groupId: string, content: Record<string, unknown>) => ({
    fileId: `file-${uniqueId}`,
    fileMetadata: { created: 0, updated: 0, versionTag: 'v1', appData: { uniqueId, groupId, archivalStatus: 0, content } },
});

const COPIES = {
    edit: file('edit', 'F-W', { title: 'Editable', tags: [], excludeFromAI: false }),
    view: file('view', 'F-W', { title: 'Read-only copy', tags: [], excludeFromAI: false }),
    made: file('made', 'F-W', { title: 'Made by an agent', tags: [], excludeFromAI: false }),
};

const INDEX: ConnectorIndex = {
    version: 1,
    folders: [{ id: 'F-W', name: 'Work', access: 'write' }],
    notes: {
        edit: { access: 'write', fileId: 'orig-edit' },
        view: { access: 'read', fileId: 'orig-view' },
    },
};

vi.mock('../../mcp/client', () => ({ createClient: () => ({}) }));
vi.mock('@homebase-id/js-lib/core', async (orig) => ({
    ...(await orig<object>()),
    getSecurityContext: async () => ({ permissionContext: { permissionGroups: [] } }),
}));
vi.mock('@/lib/homebase/ConnectorDriveProvider', () => ({
    ConnectorDriveProvider: class {
        async loadIndex() {
            return { index: INDEX };
        }
    },
}));
vi.mock('@/lib/homebase/NotesDriveProvider', () => ({
    NotesDriveProvider: class {
        constructor(_client: unknown, drive: unknown) {
            drives.push(drive);
        }
        async queryNotes(cursor?: string) {
            return cursor ? { notes: [], cursor } : { notes: Object.values(COPIES), cursor: 'end' };
        }
    },
}));

describe('MCP drive deps on the connector drive (#1543)', () => {
    it('reads notes from the connector drive, with each copy\'s access from the index', async () => {
        const { createDriveDeps } = await import('../../mcp/drive');
        const { JOURNAL_CONNECTOR_DRIVE } = await import('@/lib/homebase/config');
        const deps = createDriveDeps({} as McpCredentials);

        expect(drives).toEqual([JOURNAL_CONNECTOR_DRIVE]);
        expect(await deps.listFolders()).toEqual([{ id: 'F-W', name: 'Work', isPublic: undefined }]);

        const grants = await deps.loadGrants();
        const access = Object.fromEntries((await deps.listNotes()).map((n) => [n.id, noteAccess(grants, n)]));
        // A read-only copy is reported read-only; a note an agent made takes its folder's access.
        expect(access).toEqual({ edit: 'write', view: 'read', made: 'write' });
    });

    it('has no way to create or grant a folder, only to ask', async () => {
        const { createDriveDeps } = await import('../../mcp/drive');
        const deps = createDriveDeps({} as McpCredentials) as unknown as Record<string, unknown>;
        expect(deps.createFolder).toBeUndefined();
        expect(deps.grantFolder).toBeUndefined();
        expect(typeof deps.requestAccess).toBe('function');
    });
});

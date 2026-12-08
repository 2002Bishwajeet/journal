/** #1558: an MCP login from before #1543 still holds the journal drive; the server refuses it, the app tells the owner. */
import { describe, it, expect, vi } from 'vitest';
import type { McpCredentials } from '../../mcp/credentials';
import { JOURNAL_DRIVE, CONNECTOR_DRIVE_REQUEST } from '@/lib/homebase/config';
import { holdsJournalDriveGrant, ownerConsoleAppUrl, showOldGrantNotice } from '@/lib/agent/oldGrant';

const grantedDrives = vi.hoisted(() => [] as unknown[]);
const contextOf = (drives: unknown[]) =>
    ({ permissionContext: { permissionGroups: [{ driveGrants: drives.map((drive) => ({ hasStorageKey: true, permissionedDrive: { drive, permission: [1, 2] } })) }] } }) as never;

vi.mock('../../mcp/client', () => ({ createClient: () => ({ getRoot: () => 'https://alice.example' }) }));
vi.mock('@/lib/homebase/ConnectorDriveProvider', () => ({
    ConnectorDriveProvider: class {
        async loadIndex() {
            return { index: { version: 1, folders: [], notes: {} } };
        }
    },
}));
vi.mock('@/lib/homebase/NotesDriveProvider', () => ({ NotesDriveProvider: class {} }));
vi.mock('@homebase-id/js-lib/core', async (orig) => ({
    ...(await orig<object>()),
    getSecurityContext: async () => contextOf(grantedDrives),
}));

describe('old whole-drive grant (#1558)', () => {
    it('detects an explicit grant on the journal drive only', () => {
        expect(holdsJournalDriveGrant(contextOf([JOURNAL_DRIVE]))).toBe(true);
        expect(holdsJournalDriveGrant(contextOf([CONNECTOR_DRIVE_REQUEST]))).toBe(false);
        expect(holdsJournalDriveGrant(contextOf([]))).toBe(false);
    });

    it('ignores the keyless read grant every token gets for anonymous share links', () => {
        const anonymous = { permissionContext: { permissionGroups: [{ driveGrants: [{ hasStorageKey: false, permissionedDrive: { drive: JOURNAL_DRIVE, permission: [1] } }] }] } } as never;
        expect(holdsJournalDriveGrant(anonymous)).toBe(false);
    });

    it('links to the app page on the owner console', () => {
        expect(ownerConsoleAppUrl('https://alice.example', 'abc')).toBe('https://alice.example/owner/apps/abc');
    });

    it('shows the notice only to someone with agent access set up, until dismissed', () => {
        expect(showOldGrantNotice({ hasGrantsFile: true, dismissed: false })).toBe(true);
        expect(showOldGrantNotice({ hasGrantsFile: false, dismissed: false })).toBe(false);
        expect(showOldGrantNotice({ hasGrantsFile: true, dismissed: true })).toBe(false);
    });

    it('the MCP refuses every call while its token reads the journal drive, and runs once it is gone', async () => {
        const { createDriveDeps } = await import('../../mcp/drive');
        const deps = createDriveDeps({ identity: 'alice.example' } as McpCredentials);

        grantedDrives.push(JOURNAL_DRIVE);
        await expect(deps.listFolders()).rejects.toThrow(/log in again: https:\/\/alice\.example\/owner\/apps\//);
        await expect(deps.loadGrants()).rejects.toThrow(/still has access to all your notes/);

        grantedDrives.length = 0;
        await expect(deps.listFolders()).resolves.toEqual([]);
    });
});

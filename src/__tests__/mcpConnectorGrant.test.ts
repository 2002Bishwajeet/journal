/** #1543: the MCP's grant names only the connector drive and the feed, and it holds no ZK key. */
import { describe, it, expect } from 'vitest';
import { DrivePermissionType } from '@homebase-id/js-lib/core';
import { mcpDriveRequests } from '../../mcp/config';
import { buildAuthUrl } from '../../mcp/youauth';
import { CONNECTOR_DRIVE_REQUEST, JOURNAL_CONNECTOR_DRIVE, JOURNAL_DRIVE, JOURNAL_PRIVATE_DRIVE } from '@/lib/homebase/config';
import { FEED_DRIVE_REQUEST } from '@/lib/share/publishNoteToFeed';

describe('the MCP grant (#1543)', () => {
    it('asks for Read+Write on the connector drive and Write only on the feed', () => {
        expect(mcpDriveRequests.map(({ alias, permissions }) => ({ alias, permissions }))).toEqual([
            { alias: JOURNAL_CONNECTOR_DRIVE.alias, permissions: [DrivePermissionType.Read, DrivePermissionType.Write] },
            { alias: FEED_DRIVE_REQUEST.alias, permissions: [DrivePermissionType.Write] },
        ]);
    });

    it('never lets the connector drive be read anonymously: every app token could read it then', () => {
        expect(CONNECTOR_DRIVE_REQUEST.allowAnonymousRead).toBeFalsy();
    });

    it('sends Homebase no notes drive but the connector drive, and no ZK key request', async () => {
        const { publicKey } = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-384' }, true, ['deriveKey', 'deriveBits']);
        const url = new URL(await buildAuthUrl('frodo.dotyou.cloud', 'https://mcp.test/callback', publicKey, 'Journal MCP (Test)'));

        expect(url.searchParams.has('zk_app_key')).toBe(false);
        const request = JSON.parse(url.searchParams.get('permission_request')!);
        const aliases = (JSON.parse(request.d) as { a: string }[]).map((drive) => drive.a);
        expect(aliases).toEqual([JOURNAL_CONNECTOR_DRIVE.alias, FEED_DRIVE_REQUEST.alias]);
        expect(aliases).not.toContain(JOURNAL_DRIVE.alias);
        expect(aliases).not.toContain(JOURNAL_PRIVATE_DRIVE.alias);
    });
});

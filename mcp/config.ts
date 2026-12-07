import type { TargetDriveAccessRequest } from '@homebase-id/js-lib/auth';
import { DrivePermissionType } from '@homebase-id/js-lib/core';
import { CONNECTOR_DRIVE_REQUEST } from '@/lib/homebase/config';
import { FEED_DRIVE_REQUEST } from '@/lib/share/publishNoteToFeed';

// Fixed: same appId/slug in dev and prod, registered once per identity via `npm run mcp:login`.
export const JOURNAL_MCP_APP_ID = '9fdd7bae5e9c453e8858b775ec892aee';
// Permanent, like JOURNAL_APP_SLUG: the server never renames an app's slug.
export const JOURNAL_MCP_APP_SLUG = 'journal-mcp';
export const JOURNAL_MCP_APP_NAME = 'Journal MCP';

/** The Journal app the MCP's login page and note links point at: JOURNAL_MCP_APP_ORIGIN, or the hosted app. */
export function appOrigin(): string {
    return (process.env.JOURNAL_MCP_APP_ORIGIN || 'https://journal.cloudx.run').replace(/\/+$/, '');
}

/**
 * Write-only on the feed, for publish_to_feed (#1543). Posts are Anonymous on a drive that allows
 * anonymous reads, which every app reads anyway (odin-core's app permission context includes the
 * anonymous drives), so publishing and updating a post needs no Read. The grant is for the whole
 * channel: a token holding it can also overwrite or delete the owner's other posts there.
 */
export const MCP_FEED_DRIVE_REQUEST: TargetDriveAccessRequest = { ...FEED_DRIVE_REQUEST, permissions: [DrivePermissionType.Write] };

/**
 * The MCP app's drives (#1543): Read+Write on the connector drive, which holds only the copies of
 * the notes the owner grants in Journal → Settings → Agent access, and Write on the feed. Nothing
 * on the journal drive or the zero-knowledge drive, and no ZK key. Homebase still gives every app
 * token Read on drives that allow anonymous reads, the journal drive among them: there the MCP can
 * read public notes and any other unencrypted file, by design, and the server refuses it every
 * encrypted file (it has no storage key for them). So the app encrypts every non-public file it
 * writes to the journal drive.
 */
export const mcpDriveRequests: TargetDriveAccessRequest[] = [CONNECTOR_DRIVE_REQUEST, MCP_FEED_DRIVE_REQUEST];

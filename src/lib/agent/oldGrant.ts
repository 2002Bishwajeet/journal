import type { SecurityContex, TargetDrive } from '@homebase-id/js-lib/core';
import { drivesEqual } from '@homebase-id/js-lib/helpers';
import { JOURNAL_DRIVE } from '@/lib/homebase/config';

/** Whether a token holds an explicit grant on the drive, whatever its caller's security level. */
export const holdsDriveGrant = (context: SecurityContex, drive: TargetDrive): boolean =>
    context.permissionContext.permissionGroups.some((g) => g.driveGrants.some((grant) => drivesEqual(grant.permissionedDrive.drive, drive)));

/**
 * Whether a token still holds an explicit grant on the journal drive: every `journal-mcp` login
 * from before #1543 does (Read+Write). odin-core lets only the owner change an app's permissions,
 * so a new login with fewer drives can't drop it (#1558). Only a grant with the storage key counts:
 * the journal drive allows anonymous reads for share links, so Homebase gives every token a keyless read grant (#1578).
 */
export const holdsJournalDriveGrant = (context: SecurityContex) =>
    context.permissionContext.permissionGroups.some((g) =>
        g.driveGrants.some((grant) => grant.hasStorageKey && drivesEqual(grant.permissionedDrive.drive, JOURNAL_DRIVE)),
    );

/** The app's page on the owner console, where its permissions are changed or the app removed. `root` from `client.getRoot()`. */
export const ownerConsoleAppUrl = (root: string, appId: string) => `${root}/owner/apps/${encodeURIComponent(appId)}`;

/**
 * The Agent access notice (#1558): the app can't read another app's registration, so it shows
 * once to anyone who has a grants file (agent access was set up) until dismissed.
 */
export const showOldGrantNotice = ({ hasGrantsFile, dismissed }: { hasGrantsFile: boolean; dismissed: boolean }) =>
    hasGrantsFile && !dismissed;

/** The MCP's tool error while its token still reads the whole journal drive. */
export const oldGrantMessage = (url: string) =>
    "Journal MCP's login still has access to all your notes, from before agents were limited to the notes you pick, so it won't run. " +
    `Open this link in a browser signed in to your Homebase, remove the old access (or remove the app), then log in again: ${url}`;

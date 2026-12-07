import type { TargetDriveAccessRequest } from "@homebase-id/js-lib/auth";
import { DrivePermissionType, type TargetDrive } from "@homebase-id/js-lib/core";
import { AppPermissionType, ContactConfig } from "@homebase-id/js-lib/network";

// Every signed-in user: connections to subscribe to, the key that allows peer push (#743),
// and peer read, without which a note shared with you can't be opened (#1494)
export const BASE_PERMISSIONS = [
    AppPermissionType.ReadConnections,
    AppPermissionType.SendPushNotifications,
    AppPermissionType.ReceiveDataFromOtherIdentitiesOnMyBehalf,
];

// Collaboration permissions required for circle-based sharing
export const COLLABORATION_PERMISSIONS = [
    AppPermissionType.SendDataToOtherIdentitiesOnMyBehalf,
    AppPermissionType.ReadCircleMembers,
    AppPermissionType.ReadConnections,
    AppPermissionType.SendPushNotifications,
    AppPermissionType.ReceiveDataFromOtherIdentitiesOnMyBehalf,
];

export const CONTACT_TARGET_DRIVE_REQUEST: TargetDriveAccessRequest = {
    ...ContactConfig.ContactTargetDrive,
    name: " ",
    description: ' ',
    permissions: [DrivePermissionType.Read],
    // Owned by the built-in contacts app; slugs only apply if the drive doesn't exist yet
    driveSlug: 'contacts',
    driveTypeSlug: 'contacts',
}

// Homebase configuration constants
export const JOURNAL_APP_ID = import.meta.env.PROD ? 'c762ee784274473480919d8080d7a825' : '38e160f1f815438a89eabc3a261e9952';
// Permanent: the server never renames an app's slug, and it is first-come per identity
export const JOURNAL_APP_SLUG = import.meta.env.PROD ? 'journal' : 'journal-dev';
export const JOURNAL_APP_NAME = `Journal${import.meta.env.PROD ? '' : ' (Local Dev)'}`;

// Fixed: a recipient subscribes to each connection with this id, and the sender pushes with it (#743, #745)
export const JOURNAL_PEER_SUBSCRIPTION_ID = '5b0c7a1e-2f3d-4e8a-9c61-7d4f0a9b8e23';

// Fixed: the push type of "a collaborator edited your shared note" (#746)
export const JOURNAL_PUSH_TYPE_EDIT = '3c9e5a74-8b1d-4f26-a07e-d15b6c92f840';

// Fixed: the push type of "an owner shared a note with you" (#745)
export const JOURNAL_PUSH_TYPE_SHARE = '8f2d6b13-5c7a-4e90-b4d8-2a1e9c6f0b57';

// Fixed: the push type of "an owner stopped sharing a note with you" (#1494)
export const JOURNAL_PUSH_TYPE_UNSHARE = 'a4c81e27-9d3f-4b65-8e02-6f7b3d1c9a48';

// Tag of the one quiet notification the service worker shows for other Homebase apps' pushes
export const OTHER_APPS_NOTIFICATION_TAG = 'homebase-other';

// Fixed: the push typeId of Settings > Notifications' "Send test" (the sw opens the app, not a note)
export const JOURNAL_TEST_PUSH_TYPE_ID = 'e4a7c2d9-3b1f-4c86-9a05-6d2e8f1b7c34';

// Drive constants per spec
export const JOURNAL_FILE_TYPE = 605;
export const JOURNAL_DATA_TYPE = 706;
/** The public copy on the journal drive of a note on the zero-knowledge drive (#1540): never pulled as a note. */
export const PUBLIC_COPY_DATA_TYPE = 726; // JOURNAL_DATA_TYPE + 20
/** A note's copy on the zero-knowledge drive while it moves there (#1541): a note only once it is checked, never pulled before. */
export const MOVING_COPY_DATA_TYPE = 736; // JOURNAL_DATA_TYPE + 30

export const FOLDER_FILE_TYPE = 606;
export const FOLDER_DATA_TYPE = 707;

export const COLLABORATION_INVITE_FILE_TYPE = 615; // JOURNAL_FILE_TYPE + 10
export const COLLABORATION_INVITE_DATA_TYPE = 716; // JOURNAL_DATA_TYPE + 10

// The owner's share-event file: the outbox item of a share push points at it (#745)
export const SHARE_PUSH_FILE_TYPE = 616;

// agent-access grants (#164)
export const AGENT_GRANTS_FILE_TYPE = 607;
export const AGENT_GRANTS_DATA_TYPE = 708;
export const AGENT_GRANTS_UNIQUE_ID = '17c711ea-6c10-49c9-a9e0-1a3acf329e1c'; // fixed: one grants file per identity

// The connector drive (#1543): its index of what agents may read and write, and the requests agents leave
export const CONNECTOR_INDEX_FILE_TYPE = 608;
export const CONNECTOR_INDEX_DATA_TYPE = 709;
export const CONNECTOR_INDEX_UNIQUE_ID = '48db7b7a-f5e7-42fb-ae3d-243715b06e21'; // fixed: one index per identity
// The MCP's log of the notes it read (#1559): note id and time only, small and rolled over
export const CONNECTOR_READ_LOG_FILE_TYPE = 618;
export const CONNECTOR_READ_LOG_DATA_TYPE = 719;
export const CONNECTOR_READ_LOG_UNIQUE_ID = '1496ff1a-37a0-4fd0-97fa-2965b2220570'; // fixed: one log per identity
export const AGENT_REQUEST_FILE_TYPE = 609;
// Each kind of agent request has its own dataType, so it is listed apart and neither can crowd out the other
export const AGENT_REQUEST_DATA_TYPES = { share: 710, access: 712 } as const;
// The app's own record of the copies (versionTags, base fields), on the journal drive where no MCP can read or write it
export const CONNECTOR_STATE_FILE_TYPE = 610;
export const CONNECTOR_STATE_DATA_TYPE = 711;
export const CONNECTOR_STATE_UNIQUE_ID = '1c0962d6-3c77-4118-852a-705cbf0015b6'; // fixed: one per identity

// "Welcome note seeded" marker (#1283): an empty encrypted file, so a later device or sign-in never seeds again
export const WELCOME_SEEDED_FILE_TYPE = 617;
export const WELCOME_SEEDED_DATA_TYPE = 718;
export const WELCOME_SEEDED_UNIQUE_ID = '5b0e3a1c-8d27-4f6a-9c41-2e7d6b8f0a53'; // fixed: one marker per identity

export const JOURNAL_DRIVE: TargetDrive = {
    alias: 'd5f411fa83fd4854a3bd7e974cc9bca9',
    type: '30743710039d4b97bbd352f343d1c9df',
};

/** The zero-knowledge drive for private notes (#1535), asked for only after the user opts in (#1539). */
export const JOURNAL_PRIVATE_DRIVE: TargetDrive = {
    alias: '05ccb3a80d2741f5af7b3a333379f703',
    type: '6ba39b9bc6fd4d38a65dca916cf5cea3',
};
/** Its permanent slug and type slug: a circle's key is sealed to each member's drive of this slug (#1542). */
export const JOURNAL_PRIVATE_DRIVE_SLUG = 'private-notes';

/**
 * The connector drive (#1543): a normal drive holding copies of the notes the owner lets AI agents use.
 * The MCP's grant names only this drive (and the feed, write-only), so Homebase, not the MCP, limits what it reaches.
 */
export const JOURNAL_CONNECTOR_DRIVE: TargetDrive = {
    alias: 'a08796d3eed14a5ebf35b8af923f26a7',
    type: 'd542c8fc7cb941088205ad6b12035c96',
};

/** Read+Write on the connector drive: the app's (asked for in Settings → Agent access) and the MCP's. */
export const CONNECTOR_DRIVE_REQUEST: TargetDriveAccessRequest = {
    ...JOURNAL_CONNECTOR_DRIVE,
    name: 'Journal Agent Notes',
    description: 'Copies of the notes you let AI agents use, chosen in Journal → Settings → Agent access',
    permissions: [DrivePermissionType.Read, DrivePermissionType.Write],
    // Permanent address: /apps/{app slug}/drives/agent-notes
    driveSlug: 'agent-notes',
    driveTypeSlug: 'agent-notes',
};

/** Attributes the journal drive needs for peer notifications (#848); Homebase reads `IsCollaborativeChannel` on a share push. */
export const JOURNAL_DRIVE_ATTRIBUTES: Record<string, string> = { IsCollaborativeChannel: 'true' };

/** The owner console's own app id (odin-js `OWNER_APP_ID`): the drives no app owns are listed under it. */
export const OWNER_CONSOLE_APP_ID = 'ac126e09-54cb-4878-a690-856be692da16';

/**
 * The Journal drive's page on the owner console, where its settings (Allow subscriptions) live:
 * `/owner/apps/{owning app}/drives/{alias}_{type}`. `appId` is the drive definition's owning app; when the app
 * can't read it, the owner console's id. The page finds the drive by alias and type alone, so either id opens it.
 * `root` must come from `dotYouClient.getRoot()` — the app is deployed cross-site, so window.location is wrong.
 */
export const ownerConsoleDriveUrl = (root: string, appId?: string | null) =>
    `${root}/owner/apps/${encodeURIComponent(appId || OWNER_CONSOLE_APP_ID)}/drives/${JOURNAL_DRIVE.alias}_${JOURNAL_DRIVE.type}`;

/** An app's page on the owner console, where the owner can remove it. `root` as for ownerConsoleDriveUrl. */
export const ownerConsoleAppUrl = (root: string, appId: string) => `${root}/owner/apps/${encodeURIComponent(appId)}`;

/** Owner console deep link for a note. `docId` is the Homebase `uniqueId`, which the console accepts in place of a fileId. */
export const ownerConsoleNoteUrl = (root: string, docId: string, appId?: string | null) =>
    `${ownerConsoleDriveUrl(root, appId)}/${docId}`;

export const MAIN_FOLDER_ID = '06cf9262-4eae-4276-b0d1-8ca3cf5be6f4';
export const COLLABORATIVE_FOLDER_ID = 'fc360190-4e23-b870-0ea4-ef233aad98ad'; // For shared/collaborative notes V2

// Folder ids for views that aren't real folders
export const PSEUDO_FOLDERS = { trash: 'trash', archive: 'archive', shared: 'shared' } as const;

export function isPseudoFolder(id: string | undefined | null): boolean {
    return id === PSEUDO_FOLDERS.trash || id === PSEUDO_FOLDERS.archive || id === PSEUDO_FOLDERS.shared;
}

// Payload keys
export const PAYLOAD_KEY_CONTENT = 'jrnl_txt'; // Yjs binary blob
export const PAYLOAD_KEY_IMAGE_PREFIX = 'jrnl_img';
/** A public note's 1200×630 link-card image (#441). Must not start with the image prefix. */
export const PAYLOAD_KEY_CARD_IMAGE = 'jrnl_card';
export const PAYLOAD_KEY_LINK_PREVIEW_PREFIX = 'jrnl_lnk';
export const PAYLOAD_KEY_AGENT_GRANTS = 'jrnl_grt';
export const PAYLOAD_KEY_CONNECTOR_INDEX = 'jrnl_idx';

// Storage keys
export const STORAGE_KEY_AUTH_TOKEN = 'BX0900';
export const STORAGE_KEY_SHARED_SECRET = 'APSS';
export const STORAGE_KEY_LAST_SYNC = 'LAST_SYNC';
/** The zero-knowledge drive's own pull cursor (#1540): a device that opts in later pulls it all once. */
export const STORAGE_KEY_LAST_ZK_SYNC = 'LAST_ZK_SYNC';


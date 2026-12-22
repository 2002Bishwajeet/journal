declare const __APP_VERSION__: string;
declare const __APP_BUILD__: string;
/** The day this build was made, as YYYY-MM-DD (vite.config.ts). */
declare const __BUILD_DATE__: string;

/** Installed only in e2e mode on an allowlisted test origin — see src/lib/e2e/testHooks.ts. */
interface JournalE2EHooks {
  /** Resolves once boot phase db-ready has fired and the boot splash has been replaced by the app UI. */
  ready(): Promise<void>;
  /** True while an edit is still queued for, or being written to, PGlite. */
  hasUnsavedEdits(): Promise<boolean>;
  /** Opens a sample ActionSheet over the app (#823). */
  showActionSheet(): Promise<void>;
  /** Opens a sample bottom sheet with a scrolling body and a text field (#823). */
  showSheet(): Promise<void>;
  /** Resolves once PGlite has flushed everything it committed to IndexedDB. */
  syncToDisk(): Promise<void>;
  /** Skips incoming invites until the page reloads, so a share arrives only through the shared pull (#732). */
  ignoreInvites(): void;
  /** Leaves 6 unsynced items, two of them with errors, for the Diagnostics spec (#800). */
  seedPendingSync(): Promise<void>;
  /** Marks the Main folder synced, so a fresh app has nothing unsynced (#1435). */
  markSynced(): Promise<void>;
  /** Leaves only image uploads (PNG bytes) in a note already on the server (#874). */
  seedImageUploads(title: string, images: number[][]): Promise<void>;
  /** Adds a synced note in Main that is shared with two people (#828). */
  seedCollaborativeNote(title: string): Promise<void>;
  /** Adds folders of `count` notes each (#1219). */
  seedFolders(folders: { name: string; count: number }[]): Promise<void>;
  /** Leaves an agent's share_note request on a local note (#325). */
  seedShareRequest(docId: string, request: import('@/types').ShareRequest): Promise<void>;
  /** Runs the sync's image upload step once. */
  uploadPendingImages(): Promise<void>;
  /** Pushes one note now, as the sync's push does (#1540). */
  pushNote(docId: string): Promise<void>;
  /** Moves the older notes to the private drive now, as a sync that worked does (#1541); returns the progress Settings shows. */
  moveNotesToZk(): Promise<import('@/lib/homebase/sync/zkMove').ZkMoveProgress | null>;
  /** A note's Yjs state on this device, as its synced jrnl_txt payload holds it (#1541). */
  noteState(docId: string): Promise<number[]>;
  /** Marks the identity's share pushes as refused by its server, so Diagnostics shows the drive fixes (#848). */
  refuseSharePush(): Promise<void>;
  /** Deletes the signed-in identity's folders (with their notes), notes and invites whose name matches the regex source; returns the names. */
  deleteFilesNamed(namePattern: string): Promise<string[]>;
  /** Subscribes to that identity's Journal peer push now (#743). */
  subscribePeerPush(odinId: string): Promise<void>;
  /** The newest entries of the signed-in identity's Journal notification list (#745). */
  journalNotifications(): Promise<{ id: string; senderId: string; unread: boolean; typeId: string; tagId: string }[]>;
  /** This identity's note as its server has it: the ids a peer update addresses, and the stored ACL (#897). */
  noteHeader(docId: string, drive?: 'journal' | 'private'): Promise<{ globalTransitId?: string; versionTag: string; acl?: { odinIdList?: string[] | null; circleIdList?: string[] | null } } | null>;
  /** The #897 security check: reads, then patches, another identity's note over peer, and says what each got. On the private drive through its share (#1656). */
  probePeerNote(
    authorOdinId: string,
    docId: string,
    globalTransitId: string,
    versionTag: string,
    drive?: 'journal' | 'private',
  ): Promise<{ read: string; patch: string }>;
  /** The files on a drive with these unique ids, as the app's token finds them; a note's title read with its key (#1554). */
  driveFiles(
    drive: 'journal' | 'private' | 'connector',
    uniqueIds: string[],
  ): Promise<{ uniqueId: string; fileId: string; dataType: number; title?: string }[]>;
  /** Starts a sign-in as the Journal MCP app; returns the owner's consent URL, which ends at /mcp/code (#1554). */
  startMcpLogin(): Promise<string>;
  /** Finishes that sign-in with the `public_key` and `salt` /mcp/code got; the token stays in this page. */
  finishMcpLogin(publicKey: string, salt: string): Promise<void>;
  /** The HTTP status of the MCP token's read of a file's header: 200, or the server's refusal. */
  mcpReadHeader(drive: 'journal' | 'private' | 'connector', fileId: string): Promise<number>;
  /** The HTTP status of an anonymous read of a file's header on `identity`. */
  anonymousReadHeader(identity: string, drive: 'journal' | 'private' | 'connector', fileId: string): Promise<number>;
  /** For the AI eval (#706): loads the agent model, then accepts every assistant proposal and records the loop's events. */
  startAgentEval(modelId: string): Promise<{ loaded: boolean; loadMs: number; loadedModelId: string; cached: boolean }>;
  /** The agent loop's events since the last call; a proposal keeps only its tool and args, and a `usage` event follows each model turn. */
  takeAgentEvents(): ({
    type: string;
    tool?: string;
    args?: unknown;
    step?: number;
    answer?: string;
    error?: string;
    message?: string;
    result?: string;
    usage?: { promptTokens: number; completionTokens: number; prefillTokensPerS: number; decodeTokensPerS: number };
  })[];
  /** The open note's id and its editor content as TipTap JSON, or null with no note open. */
  openNoteJSON(): Promise<{ docId: string; doc: unknown } | null>;
  /** Makes a note on this device read as one `authorOdinId` shared with the identity (#947). */
  markSharedWithMe(docId: string, authorOdinId: string): Promise<void>;
  /** Puts a note on the feed as far as its metadata goes (#1416). */
  seedFeedPost(docId: string, feedPostId: string, feedSummary?: string): Promise<void>;
  /**
   * Gives a note half a year of version history, three snapshots a day for days 2-21 ago ("day N", 512 bytes)
   * and one a week for weeks 5-24 ago ("week N", 8 KB), then runs the daily snapshot prune (#1054).
   */
  seedSnapshotHistory(docId: string): Promise<void>;
  /** Draws a 1200×630 link card JPEG, as src/lib/share/cardImage.ts's renderCardImage does. */
  renderCard(
    text: { title: string; excerpt?: string; author: string },
    cover?: { image: Blob; positionY: number },
  ): Promise<Blob>;
}

interface Window {
  readonly __journalE2E?: JournalE2EHooks;
  /** Debug handle in a dev build or with the debug flag, see src/lib/utils/memoryMonitor.ts. */
  memoryMonitor?: {
    start(intervalMs?: number): void;
    stop(): void;
    snapshot(): void;
    probe(): Promise<import('@/lib/utils/memoryProbe').MemoryProbe>;
  };
}

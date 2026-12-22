import type { FolderCard } from '@/lib/share/folderCard';

export interface DocumentMetadata {
    title: string;
    folderId: string; // 'main'  UUID
    tags?: string[];
    timestamps: {
        created: string;
        modified: string;
    };
    excludeFromAI: boolean;
    isPinned?: boolean;
    isPublic?: boolean;      // Shared via public link (ACL = Anonymous)
    shareDescription?: string; // Owner override for the public link-card description
    shareIndexable?: boolean;  // Owner opt-in: allow search engines to index the public note
    shareUnlisted?: boolean;   // Public by link only: left off the author page, folder page and sitemap
    feedPostId?: string;       // Global transit id of the note's Article post on the owner's feed (#1074); '' once removed from the feed (#1593)
    feedSummary?: string;      // Author-written summary, sent as the feed post's abstract (#1360)
    linkedNoteIds?: string[]; // docIds this note links to via [[ internal links (powers backlinks)
    archivalStatus?: number; // Homebase ArchivalStatus: 0 active, 2 trashed (Removed)
    // Collaboration fields
    isCollaborative?: boolean;
    circleIds?: string[];    // Circles granted access (multiple): their members are editors
    // People named on the share, lowercased: viewers, who can read but not edit (#897). Person
    // editors are a list of their own, so a stored note never changes meaning.
    odinIds?: string[];
    // People named as editors, on the private drive only (#1656). Also in `recipients`, as circle editors are.
    editorOdinIds?: string[];
    recipients?: string[];   // OdinIds of collaborators (from circle members, or named as editors)
    // Circles shared with as viewers, and their members, who read but don't edit (#682)
    viewerCircleIds?: string[];
    viewerRecipients?: string[];
    lastEditedBy?: string;   // OdinId of last editor
    authorOdinId?: string;     // Identity that owns the note (for peer fetch)
    // An agent's share_note request, waiting for the owner to confirm in the Share dialog (#325)
    shareRequest?: ShareRequest;
    // Locked behind Touch ID / Face ID (#1427). A note in a locked folder is locked too.
    locked?: boolean;
}

/**
 * What an agent asked share_note for (#325): `with` is the full set for 'people', as the Share
 * dialog's Save takes it; 'private' stops sharing with people. A circle's `id` may be its name.
 */
export interface ShareRequest {
    access: 'private' | 'public' | 'people';
    with?: { kind: 'circle' | 'person'; id: string; role: 'viewer' | 'editor' }[];
    /** The agent, as `agent:<client name>`. */
    by: string;
    /** When it asked, in ms since the epoch. */
    at: number;
}

export interface Document {
    id: string;
    metadata: DocumentMetadata;
}

export interface DocumentUpdate {
    docId: string;
    updateBlob: Uint8Array;
    createdAt: Date;
}

export interface SearchIndexEntry {
    docId: string;
    title: string;
    plainTextContent: string;
    metadata: DocumentMetadata;
}

/** Lightweight version for list rendering — no full content */
export interface NoteListEntry {
    docId: string;
    title: string;
    preview: string; // first ~150 chars of content; empty while locked
    metadata: DocumentMetadata;
    /** The note or its folder is locked (#1427). */
    locked?: boolean;
}

// Enhanced search result with match highlighting
export interface AdvancedSearchResult {
    docId: string;
    title: string;
    metadata: DocumentMetadata;
    /** Absent on a note found by search filters alone (#1230), which has `preview` instead. */
    matchType?: 'title' | 'tag' | 'content' | 'fuzzy' | 'semantic';
    score: number;
    /** The first 150 characters of the note, on a note found by filters alone. */
    preview?: string;
    /** Highlighted title snippet with <mark> tags if title matched */
    titleHighlight?: string;
    /** Highlighted content snippet with <mark> tags showing match context */
    contentHighlight?: string;
}

export interface Folder {
    id: string;
    name: string;
    createdAt: Date;
    isPublic?: boolean; // Shared folder: every note in it is public (#618)
    locked?: boolean;   // Locked folder: every note in it is locked (#1427)
}


// Folder file content stored in Homebase
export interface FolderFile {
    name: string;
    isCollaborative: boolean; // V2 placeholder
    needsPassword: boolean;   // V2 placeholder
    color?: string;
    isPublic?: boolean;       // Shared folder: stored unencrypted with an Anonymous ACL (#618)
    card?: FolderCard;        // Its link card image payload and what it was drawn from (#644)
    locked?: boolean;         // Locked folder (#1427)
}

// Note file content stored in Homebase header
// folderId is stored as groupId in Homebase, not in content
export interface NoteFileContent {
    title: string;
    tags: string[];
    excludeFromAI: boolean;
    isPinned?: boolean;
    isPublic?: boolean;      // Shared via public link (ACL = Anonymous)
    shareDescription?: string;
    shareIndexable?: boolean;
    shareUnlisted?: boolean;
    feedPostId?: string;
    feedSummary?: string;
    // Collaboration fields
    isCollaborative?: boolean;
    circleIds?: string[];
    odinIds?: string[];      // Named viewers (#897)
    editorOdinIds?: string[]; // Named editors, also in recipients (#1656)
    recipients?: string[];   // OdinIds of collaborators (from circle members, or named as editors)
    viewerCircleIds?: string[]; // Circles shared with as viewers (#682)
    viewerRecipients?: string[]; // Their members
    lastEditedBy?: string;
    shareRequest?: ShareRequest;
    locked?: boolean;        // Locked behind Touch ID / Face ID (#1427)
}

export interface CollaborationInviteContent {
    authorOdinId: string;
    noteUniqueId: string;
    noteTitle: string;
    notePreview: string;
    sharedAt: string;
}

/** A named search; `query` is in the search dialog's syntax, as typed (#1645). */
export interface SavedSearch {
    id: string;
    name: string;
    query: string;
}

// Sync tracking for local ↔ remote mapping
export interface SyncRecord {
    localId: string;
    entityType: 'folder' | 'note';
    remoteFileId?: string;
    versionTag?: string;
    lastSyncedAt?: string;
    syncStatus: 'pending' | 'synced' | 'conflict' | 'error' | 'pending_delete';
    contentHash?: string;
    encryptedKeyHeader?: string;
    authorOdinId?: string;
    globalTransitId?: string;
    dirtyGeneration?: number;
    /** The file is on the zero-knowledge drive (#1540). */
    zkDrive?: boolean;
}

// Image pending upload for retry queue
export interface PendingImageUpload {
    id: string;
    noteDocId: string;
    blobData: Uint8Array;
    contentType: string;
    status: 'pending' | 'uploading' | 'failed' | 'failed_permanent' | 'discarded' | 'synced';
    retryCount: number;
    payloadKey?: string; // Set after successful upload
    createdAt: string;
}

// App state types
export type SyncStatus = 'idle' | 'syncing' | 'error' | 'offline';

export interface AppState {
    isAuthenticated: boolean;
    identity?: string;
    syncStatus: SyncStatus;
    lastSyncAt?: Date;
}

/** What a sync error can belong to; `search` is a saved search. */
export type SyncErrorEntity = 'folder' | 'note' | 'image' | 'search';

// Sync error tracking
export interface SyncError {
    id?: number;
    entityId: string;
    entityType: SyncErrorEntity;
    operation: 'push' | 'pull' | 'upload';
    errorMessage: string;
    errorCode?: string;
    retryCount: number;
    nextRetryAt?: string;
    createdAt: string;
    resolvedAt?: string;
}

// Version history snapshot, without its blobs (#158)
export interface SnapshotMeta {
    id: number;
    preview: string;
    wordCount: number;
    createdAt: Date;
    /** Stored size of the snapshot's state, for the retention byte budget */
    bytes: number;
}

// Progress tracking for sync operations
export interface SyncProgress {
    phase: 'pull' | 'push' | 'images';
    current: number;
    total: number;
    message?: string;
}

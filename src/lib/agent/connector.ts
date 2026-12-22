/**
 * The connector drive (#1543): the only notes drive an MCP's grant names. The app copies the notes
 * the owner grants in Settings → Agent access there, merges agents' writes on those copies back
 * into the originals, and carries out the requests agents leave there. Homebase, not the MCP,
 * keeps an MCP away from everything else.
 *
 * Pure logic only, shared by the app and the MCP server, like ./grants.
 */
import { resolveAccess, type AgentAccess, type AgentGrants } from './grants';
import { isOdinId, normalizeOdinId } from '@/lib/homebase/shareTargets';
import type { DocumentMetadata, ShareRequest } from '@/types';

export type CopyAccess = Exclude<AgentAccess, 'none'>;

/** The note fields an agent's write may change (update_note, delete_note, publish_to_feed). */
export const AGENT_FIELDS = ['title', 'tags', 'folderId', 'archivalStatus', 'feedPostId', 'feedSummary'] as const;
export type AgentFields = Pick<DocumentMetadata, (typeof AGENT_FIELDS)[number]>;

/** One copy as the MCP sees it in the index. */
export interface IndexEntry {
    access: CopyAccess;
    /** The original's file: a copy keeps the original's image srcs, and its images by the same keys. */
    fileId: string;
    /** The original is on the journal drive, where a person can't be an editor (#1656). Left out: not known. */
    onJournalDrive?: true;
    /** The agent's last write to the copy couldn't be taken in yet: get_note reports it. */
    mergeError?: string;
}

/** One copy as the app last wrote it, in its own state (MirrorState). */
export interface IndexedCopy extends IndexEntry {
    /** The original's versionTag when copied: another one means the original changed. */
    source: string;
    /** The copy's versionTag after the app wrote it: another one means an agent wrote it. */
    copy: string;
    /** AGENT_FIELDS as copied, so an agent's change can be told from the owner's. */
    base: AgentFields;
}

/**
 * The app's index of the connector drive: the folders and notes agents may use, each with its
 * access. The MCP reads only it and the copies. Agents can write it too, so the app never trusts
 * it: it writes it from its own MirrorState.
 */
export interface ConnectorIndex {
    version: 1;
    folders: { id: string; name: string; access: CopyAccess; isPublic?: boolean }[];
    notes: Record<string, IndexEntry>;
    /** "Let agents ask to share notes" (#325), as in the grants. */
    allowShareRequests?: true;
    /** Private notes are on (#1664). Left out: written by an app that didn't say. */
    privateNotes?: boolean;
    /** Each note's last share request the app refused, kept here (not as a file) so get_sharing can say why. */
    refused?: Record<string, Refusal>;
}

/** A share request the app refused, and when (ms since the epoch). */
export interface Refusal {
    share: ShareRequest;
    reason: string;
    at: number;
}

/**
 * What the app knows of each copy, kept encrypted on the journal drive, where no MCP can read or
 * write it, so a forged entry can't make an agent's write look like the app's own.
 */
export interface MirrorState {
    version: 1;
    notes: Record<string, IndexedCopy>;
    refused?: Record<string, Refusal>;
}

/** The notes the MCP read (#1559): id and time only, never content. Oldest first. */
export interface ReadLog {
    version: 1;
    reads: { noteId: string; at: number }[];
}

/** The most reads the log keeps: the oldest roll off, so the file stays small. */
export const MAX_READ_LOG = 200;

export const EMPTY_READ_LOG: ReadLog = { version: 1, reads: [] };

/** EMPTY_READ_LOG for anything that isn't a log; keeps only each read's id and time, up to the cap. */
export function parseReadLog(json: unknown): ReadLog {
    if (!isRecord(json) || json.version !== 1 || !Array.isArray(json.reads)) return EMPTY_READ_LOG;
    const reads = json.reads
        .filter((r): r is { noteId: string; at: number } => isRecord(r) && typeof r.noteId === 'string' && typeof r.at === 'number')
        .map(({ noteId, at }) => ({ noteId, at }));
    return { version: 1, reads: reads.slice(-MAX_READ_LOG) };
}

/** `log` with a read of each note in `noteIds` at `at`, rolled over to the cap. */
export const appendReads = (log: ReadLog, noteIds: readonly string[], at: number): ReadLog => ({
    version: 1,
    reads: [...log.reads, ...noteIds.map((noteId) => ({ noteId, at }))].slice(-MAX_READ_LOG),
});

export const EMPTY_INDEX: ConnectorIndex = { version: 1, folders: [], notes: {} };
export const EMPTY_STATE: MirrorState = { version: 1, notes: {} };

const isCopyAccess = (value: unknown): value is CopyAccess => value === 'read' || value === 'write';
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** EMPTY_INDEX for anything that isn't an index; drops entries that aren't well formed. */
export function parseIndex(json: unknown): ConnectorIndex {
    if (!isRecord(json) || json.version !== 1 || !Array.isArray(json.folders) || !isRecord(json.notes)) return EMPTY_INDEX;
    const folders = json.folders.filter(
        (f): f is ConnectorIndex['folders'][number] => isRecord(f) && typeof f.id === 'string' && typeof f.name === 'string' && isCopyAccess(f.access)
    );
    const refused = parseRefused(json.refused);
    return {
        version: 1,
        folders,
        notes: wellFormed<IndexEntry>(json.notes),
        ...(json.allowShareRequests === true && { allowShareRequests: true }),
        ...(typeof json.privateNotes === 'boolean' && { privateNotes: json.privateNotes }),
        ...(refused && { refused }),
    };
}

const parseRefused = (json: unknown): Record<string, Refusal> | undefined => {
    if (!isRecord(json)) return undefined;
    const entries = Object.entries(json).filter(
        (entry): entry is [string, Refusal] => isRecord(entry[1]) && typeof entry[1].reason === 'string' && typeof entry[1].at === 'number' && isRecord(entry[1].share)
    );
    return entries.length > 0 ? Object.fromEntries(entries) : undefined;
};

const wellFormed = <T extends IndexEntry>(notes: Record<string, unknown>, extra: (entry: Record<string, unknown>) => boolean = () => true) =>
    Object.fromEntries(
        Object.entries(notes).filter(
            (entry): entry is [string, T] => isRecord(entry[1]) && isCopyAccess(entry[1].access) && typeof entry[1].fileId === 'string' && extra(entry[1])
        )
    );

/** EMPTY_STATE for anything that isn't a MirrorState; drops entries that aren't well formed. */
export function parseState(json: unknown): MirrorState {
    if (!isRecord(json) || json.version !== 1 || !isRecord(json.notes)) return EMPTY_STATE;
    const refused = parseRefused(json.refused);
    return {
        version: 1,
        notes: wellFormed<IndexedCopy>(json.notes, (e) => typeof e.source === 'string' && typeof e.copy === 'string' && isRecord(e.base)),
        ...(refused && { refused }),
    };
}

/** The index the MCP reads, from the app's state: each copy's access, original file, its drive and merge error only. */
export function publicIndex(folders: ConnectorIndex['folders'], state: MirrorState, allowShareRequests: boolean | undefined, privateNotes?: boolean): ConnectorIndex {
    const notes = Object.fromEntries(
        Object.entries(state.notes).map(([id, { access, fileId, onJournalDrive, mergeError }]) => [id, { access, fileId, ...(onJournalDrive && { onJournalDrive }), ...(mergeError && { mergeError }) }])
    );
    return {
        version: 1,
        folders,
        notes,
        ...(allowShareRequests && { allowShareRequests: true }),
        ...(privateNotes !== undefined && { privateNotes }),
        ...(state.refused && { refused: state.refused }),
    };
}

/**
 * The grants an MCP applies on top of what the drive lets it reach: each copy's own access, and a
 * copied folder's for a note an agent made there that the app hasn't taken in yet.
 */
export function indexGrants(index: ConnectorIndex): AgentGrants {
    return {
        version: 1,
        folders: Object.fromEntries(index.folders.map((f) => [f.id, f.access])),
        notes: Object.fromEntries(Object.entries(index.notes).map(([id, copy]) => [id, copy.access])),
        ...(index.allowShareRequests && { allowShareRequests: true }),
    };
}

/** A request an agent leaves on the connector drive, for the app to carry out (share) or the owner to answer (access). */
export type AgentRequest =
    | { kind: 'share'; noteId: string; share: ShareRequest; refused?: string }
    | { kind: 'access'; folder: string; access: CopyAccess; reason?: string; by: string; at: number };

export const MALFORMED_SHARE = 'The request is malformed.';

/** A share entry as the app takes it: a circle by id or name, or a person by Homebase identity, as viewer or editor. */
const isShareEntry = (entry: unknown): boolean =>
    isRecord(entry) &&
    typeof entry.id === 'string' &&
    !!entry.id.trim() &&
    (entry.role === 'viewer' || entry.role === 'editor') &&
    (entry.kind === 'circle' || (entry.kind === 'person' && isOdinId(normalizeOdinId(entry.id))));

/** A request, or null for a file that isn't one. A share request that is malformed comes back refused, never to be run. */
export function parseRequest(json: unknown): AgentRequest | null {
    if (!isRecord(json)) return null;
    if (json.kind === 'share' && typeof json.noteId === 'string' && isRecord(json.share)) {
        const { access, by, at, with: entries } = json.share;
        const valid =
            (access === 'private' || access === 'public' || access === 'people') &&
            typeof by === 'string' &&
            (entries === undefined || (Array.isArray(entries) && entries.every(isShareEntry)));
        const share = { access, by, at: typeof at === 'number' ? at : 0, ...(entries !== undefined && { with: entries }) } as ShareRequest;
        const refused = valid ? (typeof json.refused === 'string' ? json.refused : undefined) : MALFORMED_SHARE;
        return { kind: 'share', noteId: json.noteId, share, ...(refused && { refused }) };
    }
    if (json.kind === 'access' && typeof json.folder === 'string' && json.folder.trim() && isCopyAccess(json.access) && typeof json.by === 'string') {
        return {
            kind: 'access',
            folder: json.folder.trim(),
            access: json.access,
            ...(typeof json.reason === 'string' && { reason: json.reason }),
            by: json.by,
            at: typeof json.at === 'number' ? json.at : 0,
        };
    }
    return null;
}

export interface MirrorFolder {
    id: string;
    name: string;
    isPublic?: boolean;
    locked?: boolean;
}

export interface MirrorNote {
    id: string;
    folderId: string;
    excludeFromAI?: boolean;
    locked?: boolean;
    archivalStatus?: number;
}

/**
 * What the connector drive should hold: each granted folder and note with its access. A locked
 * note or folder (#1427) and an excludeFromAI note never get there, wherever the note moves; nor
 * does a note in Trash.
 */
export function planMirror(
    grants: AgentGrants,
    folders: readonly MirrorFolder[],
    notes: readonly MirrorNote[]
): { folders: ConnectorIndex['folders']; notes: Map<string, CopyAccess> } {
    const locked = new Set(folders.filter((f) => f.locked).map((f) => f.id));
    const plannedFolders = folders.flatMap((f) => {
        const access = grants.folders[f.id];
        return !f.locked && access && access !== 'none' ? [{ id: f.id, name: f.name, access, ...(f.isPublic && { isPublic: true }) }] : [];
    });
    const plannedNotes = new Map<string, CopyAccess>();
    for (const note of notes) {
        if (note.archivalStatus === 2) continue;
        const access = resolveAccess(grants, {
            noteId: note.id,
            folderId: note.folderId,
            excludeFromAI: note.excludeFromAI,
            locked: note.locked || locked.has(note.folderId),
        });
        if (access !== 'none') plannedNotes.set(note.id, access);
    }
    return { folders: plannedFolders, notes: plannedNotes };
}

/** AGENT_FIELDS as a copy's file stores them: no tags is [], no archival status is 0. */
export const agentFields = (metadata: Partial<DocumentMetadata>): AgentFields => ({
    ...(Object.fromEntries(AGENT_FIELDS.map((field) => [field, metadata[field]])) as AgentFields),
    tags: metadata.tags ?? [],
    archivalStatus: metadata.archivalStatus ?? 0,
});

/** The folder an access request names: the owner's folder of that name, ignoring case; none means approving creates it. */
export const requestedFolder = <T extends { name: string }>(folders: readonly T[], name: string): T | undefined =>
    folders.find((f) => f.name.trim().toLowerCase() === name.trim().toLowerCase());

/**
 * Why the app won't carry out an agent's share request, or undefined when it will: only for a note
 * on the connector drive with Read+write (never a locked one, which is never there), and, except to
 * make a public note private again, only once the owner let agents ask to share notes.
 */
export function shareRefusal(
    grants: AgentGrants,
    access: CopyAccess | undefined,
    onDrive: boolean,
    metadata: Pick<DocumentMetadata, 'isPublic'>,
    share: ShareRequest
): string | undefined {
    if (!access || !onDrive) return 'Agents have no access to this note.';
    if (access !== 'write') return 'The note is read-only for agents.';
    if (!(share.access === 'private' && metadata.isPublic) && !grants.allowShareRequests) {
        return 'The owner has not let agents ask to share notes ("Let agents ask to share notes" in Journal → Settings → Agent access).';
    }
    return undefined;
}

/** The fields an agent changed: those where the copy now differs from what the app copied. */
export function agentChanges(base: AgentFields, copy: AgentFields): Partial<AgentFields> {
    const same = (a: unknown, b: unknown) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
    return Object.fromEntries(AGENT_FIELDS.filter((field) => !same(base[field], copy[field])).map((field) => [field, copy[field]]));
}

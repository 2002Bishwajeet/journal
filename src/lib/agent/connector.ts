/**
 * The connector drive (#1543): the only notes drive an MCP's grant names. The app copies the notes
 * the owner grants in Settings → Agent access there, merges agents' writes on those copies back
 * into the originals, and carries out the requests agents leave there. Homebase, not the MCP,
 * keeps an MCP away from everything else.
 *
 * Pure logic only, shared by the app and the MCP server, like ./grants.
 */
import { resolveAccess, type AgentAccess, type AgentGrants } from './grants';
import type { DocumentMetadata, ShareRequest } from '@/types';

export type CopyAccess = Exclude<AgentAccess, 'none'>;

/** The note fields an agent's write may change (update_note, delete_note, publish_to_feed). */
export const AGENT_FIELDS = ['title', 'tags', 'folderId', 'archivalStatus', 'feedPostId', 'feedSummary'] as const;
export type AgentFields = Pick<DocumentMetadata, (typeof AGENT_FIELDS)[number]>;

/** One copy as the app last wrote it. */
export interface IndexedCopy {
    access: CopyAccess;
    /** The original's file: a copy keeps the original's image srcs, and its images by the same keys. */
    fileId: string;
    /** The original's versionTag when copied: another one means the original changed. */
    source: string;
    /** The copy's versionTag after the app wrote it: another one means an agent wrote it. */
    copy: string;
    /** AGENT_FIELDS as copied, so an agent's change can be told from the owner's. */
    base: AgentFields;
    /** The agent's last write to the copy couldn't be taken in yet: get_note reports it. */
    mergeError?: string;
}

/**
 * The app's index of the connector drive: the folders and notes agents may use, each with its
 * access. The MCP reads only it and the copies; only the app writes it.
 */
export interface ConnectorIndex {
    version: 1;
    folders: { id: string; name: string; access: CopyAccess; isPublic?: boolean }[];
    notes: Record<string, IndexedCopy>;
    /** "Let agents ask to share notes" (#325), as in the grants. */
    allowShareRequests?: true;
}

export const EMPTY_INDEX: ConnectorIndex = { version: 1, folders: [], notes: {} };

const isCopyAccess = (value: unknown): value is CopyAccess => value === 'read' || value === 'write';
const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null;

/** EMPTY_INDEX for anything that isn't an index; drops entries that aren't well formed. */
export function parseIndex(json: unknown): ConnectorIndex {
    if (!isRecord(json) || json.version !== 1 || !Array.isArray(json.folders) || !isRecord(json.notes)) return EMPTY_INDEX;
    const folders = json.folders.filter(
        (f): f is ConnectorIndex['folders'][number] => isRecord(f) && typeof f.id === 'string' && typeof f.name === 'string' && isCopyAccess(f.access)
    );
    const notes = Object.fromEntries(
        Object.entries(json.notes).filter(
            (entry): entry is [string, IndexedCopy] =>
                isRecord(entry[1]) && isCopyAccess(entry[1].access) && typeof entry[1].fileId === 'string' && isRecord(entry[1].base)
        )
    );
    return { version: 1, folders, notes, ...(json.allowShareRequests === true && { allowShareRequests: true }) };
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

export function parseRequest(json: unknown): AgentRequest | null {
    if (!isRecord(json)) return null;
    if (json.kind === 'share' && typeof json.noteId === 'string' && isRecord(json.share)) {
        const share = json.share as unknown as ShareRequest;
        if (!['private', 'public', 'people'].includes(share.access) || typeof share.by !== 'string') return null;
        return { kind: 'share', noteId: json.noteId, share, ...(typeof json.refused === 'string' && { refused: json.refused }) };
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

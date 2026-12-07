/**
 * Agent-access grants: what a local agent (Claude Code, Codex, ...) may see or edit.
 * Pure logic only — no imports from @/lib/db, React, or the Homebase SDK, so it can be
 * shared by the app and the MCP server (#164).
 */

export type AgentAccess = 'none' | 'read' | 'write';

export interface AgentGrants {
    version: 1;
    folders: Record<string, AgentAccess>;
    notes: Record<string, AgentAccess>;
    /**
     * "Let agents ask to share notes" (#325): share_note may leave a request for the owner to
     * confirm. Optional so an older app reads the file as before, and drops it (off) on save.
     */
    allowShareRequests?: true;
    /**
     * Until when (ms since the epoch) agents may read copies on the connector drive (#1559). Unset
     * means no term yet (the app starts one for existing grants as soon as it loads them); 0 or a past time means read access is off.
     */
    readUntil?: number;
}

/** How long read access lasts after it is granted or renewed. */
export const READ_TERM_MS = 30 * 24 * 60 * 60 * 1000;

/** Whether copies may be on the connector drive now. */
export const readActive = (grants: AgentGrants, now: number): boolean => grants.readUntil === undefined || grants.readUntil > now;

export const renewRead = (grants: AgentGrants, now: number): AgentGrants => ({ ...grants, readUntil: now + READ_TERM_MS });

/** Read access off: every copy goes at the next pass. */
export const stopRead = (grants: AgentGrants): AgentGrants => ({ ...grants, readUntil: 0 });

/** Every grant gone and read access off. */
export const revokeAll = (): AgentGrants => ({ ...EMPTY_GRANTS, readUntil: 0 });

/** After a grant is set: starts a term when none runs, so a read or write grant made while access is off or expired switches it on. Setting 'none' never does. */
export const withReadTerm = (grants: AgentGrants, access: AgentAccess | null, now: number): AgentGrants =>
    access === null || access === 'none' || (grants.readUntil !== undefined && readActive(grants, now)) ? grants : renewRead(grants, now);

/** Grants made before terms existed have none: they get the first term now. */
export const needsFirstTerm = (grants: AgentGrants): boolean =>
    grants.readUntil === undefined && (Object.keys(grants.folders).length > 0 || Object.keys(grants.notes).length > 0);

export const EMPTY_GRANTS: AgentGrants = {
    version: 1,
    folders: {},
    notes: {},
};

const VALID_ACCESS: readonly AgentAccess[] = ['none', 'read', 'write'];

function isAgentAccess(value: unknown): value is AgentAccess {
    return typeof value === 'string' && (VALID_ACCESS as readonly string[]).includes(value);
}

/**
 * Resolve what an agent may do with a note. `excludeFromAI` and a lock (#1427: the note's or
 * its folder's) always win. A note-level override (including 'none') beats its folder's
 * grant. Falling through everything, the default is 'none'.
 */
export function resolveAccess(
    grants: AgentGrants,
    { noteId, folderId, excludeFromAI, locked }: { noteId: string; folderId: string; excludeFromAI?: boolean; locked?: boolean }
): AgentAccess {
    if (excludeFromAI === true || locked === true) return 'none';

    const noteOverride = grants.notes[noteId];
    if (noteOverride !== undefined) return noteOverride;

    const folderGrant = grants.folders[folderId];
    if (folderGrant !== undefined) return folderGrant;

    return 'none';
}

export function folderAccess(grants: AgentGrants, folderId: string): AgentAccess {
    return grants.folders[folderId] ?? 'none';
}

/** Returns a new AgentGrants; never mutates `grants`. Setting 'none' deletes the folder's key. */
export function setFolderAccess(grants: AgentGrants, folderId: string, access: AgentAccess): AgentGrants {
    const folders = { ...grants.folders };
    if (access === 'none') {
        delete folders[folderId];
    } else {
        folders[folderId] = access;
    }
    return { ...grants, folders };
}

/** Returns a new AgentGrants; never mutates `grants`. `access: null` removes the note override. */
export function setNoteAccess(grants: AgentGrants, noteId: string, access: AgentAccess | null): AgentGrants {
    const notes = { ...grants.notes };
    if (access === null) {
        delete notes[noteId];
    } else {
        notes[noteId] = access;
    }
    return { ...grants, notes };
}

function parseAccessMap(value: unknown): Record<string, AgentAccess> {
    const result: Record<string, AgentAccess> = {};
    for (const [key, entry] of Object.entries(value as Record<string, unknown>)) {
        if (isAgentAccess(entry)) result[key] = entry;
    }
    return result;
}

/** Returns EMPTY_GRANTS for anything that isn't {version:1, folders:object, notes:object}. */
export function parseGrants(json: unknown): AgentGrants {
    if (typeof json !== 'object' || json === null) return EMPTY_GRANTS;

    const candidate = json as { version?: unknown; folders?: unknown; notes?: unknown; allowShareRequests?: unknown; readUntil?: unknown };
    if (
        candidate.version !== 1 ||
        typeof candidate.folders !== 'object' || candidate.folders === null ||
        typeof candidate.notes !== 'object' || candidate.notes === null
    ) {
        return EMPTY_GRANTS;
    }

    return {
        version: 1,
        folders: parseAccessMap(candidate.folders),
        notes: parseAccessMap(candidate.notes),
        ...(candidate.allowShareRequests === true && { allowShareRequests: true }),
        ...(typeof candidate.readUntil === 'number' && Number.isFinite(candidate.readUntil) && { readUntil: candidate.readUntil }),
    };
}

/** #1543: the connector drive's pure rules, shared by the app and the MCP. */
import { describe, it, expect } from 'vitest';
import {
    agentChanges,
    agentFields,
    indexGrants,
    parseIndex,
    parseRequest,
    planMirror,
    requestedFolder,
    shareRefusal,
    parseState,
    publicIndex,
    EMPTY_INDEX,
    EMPTY_STATE,
    MALFORMED_SHARE,
} from '@/lib/agent/connector';
import type { AgentGrants } from '@/lib/agent/grants';

const GRANTS: AgentGrants = { version: 1, folders: { work: 'write', vault: 'write', ref: 'read' }, notes: { pinned: 'read', hidden: 'none' } };
const FOLDERS = [
    { id: 'work', name: 'Work' },
    { id: 'vault', name: 'Vault', locked: true },
    { id: 'ref', name: 'Reference', isPublic: true },
    { id: 'other', name: 'Other' },
];

describe('planMirror', () => {
    it('plans granted folders and notes with their access, never a locked or excluded one', () => {
        const plan = planMirror(GRANTS, FOLDERS, [
            { id: 'a', folderId: 'work' },
            { id: 'b', folderId: 'ref' },
            { id: 'pinned', folderId: 'work' },
            { id: 'hidden', folderId: 'work' },
            { id: 'own-lock', folderId: 'work', locked: true },
            { id: 'in-vault', folderId: 'vault' },
            { id: 'excluded', folderId: 'work', excludeFromAI: true },
            { id: 'trashed', folderId: 'work', archivalStatus: 2 },
            { id: 'elsewhere', folderId: 'other' },
        ]);
        expect(plan.folders).toEqual([
            { id: 'work', name: 'Work', access: 'write' },
            { id: 'ref', name: 'Reference', access: 'read', isPublic: true },
        ]);
        expect(Object.fromEntries(plan.notes)).toEqual({ a: 'write', b: 'read', pinned: 'read' });
    });

    it('keeps a locked note out wherever it moves, and a note out once its folder is locked', () => {
        const locked = { id: 'n', folderId: 'other', locked: true };
        for (const folderId of ['other', 'work', 'other']) expect(planMirror(GRANTS, FOLDERS, [{ ...locked, folderId }]).notes.size).toBe(0);
        expect(planMirror(GRANTS, FOLDERS, [{ id: 'n', folderId: 'work' }]).notes.size).toBe(1);
        expect(planMirror(GRANTS, FOLDERS, [{ id: 'n', folderId: 'vault' }]).notes.size).toBe(0);
        // A per-note grant doesn't reach into a locked folder either
        expect(planMirror({ ...GRANTS, notes: { n: 'write' } }, FOLDERS, [{ id: 'n', folderId: 'vault' }]).notes.size).toBe(0);
    });
});

describe('the index', () => {
    const copy = { access: 'read' as const, fileId: 'f', source: 's', copy: 'c', base: { title: 'T', tags: [], folderId: 'work', archivalStatus: 0 } };

    it('gives the MCP each copy\'s access and its folders\', and the share opt-in', () => {
        const index = { version: 1 as const, folders: [{ id: 'work', name: 'Work', access: 'write' as const }], notes: { n: copy }, allowShareRequests: true as const };
        expect(indexGrants(index)).toEqual({ version: 1, folders: { work: 'write' }, notes: { n: 'read' }, allowShareRequests: true });
        expect(indexGrants(EMPTY_INDEX)).toEqual({ version: 1, folders: {}, notes: {} });
    });

    it('reads anything malformed as empty and drops bad entries', () => {
        expect(parseIndex(null)).toEqual(EMPTY_INDEX);
        expect(parseIndex({ version: 2, folders: [], notes: {} })).toEqual(EMPTY_INDEX);
        expect(
            parseIndex({ version: 1, folders: [{ id: 'a', name: 'A', access: 'write' }, { id: 'b', name: 'B', access: 'none' }], notes: { n: copy, bad: { access: 'owner' } } })
        ).toEqual({ version: 1, folders: [{ id: 'a', name: 'A', access: 'write' }], notes: { n: copy } });
    });
});

describe("the app's own state", () => {
    const copy = { access: 'write' as const, fileId: 'f', source: 's', copy: 'c', base: { title: 'T', tags: [], folderId: 'work', archivalStatus: 0 }, mergeError: 'E' };

    it('publishes only access, file and merge error to the MCP', () => {
        const index = publicIndex([], { version: 1, notes: { n: copy } }, true);
        expect(index).toEqual({ version: 1, folders: [], notes: { n: { access: 'write', fileId: 'f', mergeError: 'E' } }, allowShareRequests: true });
    });

    it('reads anything malformed as empty and drops entries without their versionTags', () => {
        expect(parseState(null)).toEqual(EMPTY_STATE);
        expect(parseState({ version: 1, notes: { n: copy, bad: { access: 'write', fileId: 'f' } } })).toEqual({ version: 1, notes: { n: copy } });
    });
});

describe('requests', () => {
    it('parses share and access requests, and nothing else', () => {
        const share = { access: 'public', by: 'agent:x', at: 1 };
        expect(parseRequest({ kind: 'share', noteId: 'n', share })).toEqual({ kind: 'share', noteId: 'n', share });
        expect(parseRequest({ kind: 'share', noteId: 'n', share: { ...share, access: 'everyone' } })).toMatchObject({ refused: MALFORMED_SHARE });
        expect(parseRequest({ kind: 'share', share })).toBeNull();
        expect(parseRequest({ kind: 'access', folder: ' Work ', access: 'read', by: 'agent:x', at: 2 })).toEqual({ kind: 'access', folder: 'Work', access: 'read', by: 'agent:x', at: 2 });
        expect(parseRequest({ kind: 'access', folder: 'Work', access: 'none', by: 'agent:x' })).toBeNull();
        expect(parseRequest({ kind: 'grant', folder: 'Work' })).toBeNull();
    });

    it('marks a malformed share request refused instead of failing on it every pass (#1543)', () => {
        const people = (entries: unknown) => parseRequest({ kind: 'share', noteId: 'n', share: { access: 'people', by: 'agent:x', at: 1, with: entries } });
        const valid = [
            { kind: 'person', id: 'sam.dotyou.cloud', role: 'editor' },
            { kind: 'circle', id: 'Friends', role: 'viewer' },
        ];
        expect(people(valid)).not.toHaveProperty('refused');
        for (const bad of [
            'sam.dotyou.cloud',
            [{ kind: 'person', id: 'not an identity', role: 'viewer' }],
            [{ kind: 'person', id: 'sam.dotyou.cloud', role: 'owner' }],
            [{ kind: 'group', id: 'x', role: 'viewer' }],
            [{ kind: 'circle', id: '  ', role: 'viewer' }],
            [null],
        ]) {
            expect(people(bad)).toMatchObject({ kind: 'share', noteId: 'n', refused: MALFORMED_SHARE });
        }
    });

    it('finds the folder an access request names, ignoring case', () => {
        expect(requestedFolder(FOLDERS, ' work ')?.id).toBe('work');
        expect(requestedFolder(FOLDERS, 'New')).toBeUndefined();
    });

    it('refuses to share a note that is not on the drive, read-only, or without the opt-in', () => {
        const share = { access: 'public' as const, by: 'agent:x', at: 1 };
        const optedIn = { ...GRANTS, allowShareRequests: true as const };
        expect(shareRefusal(optedIn, undefined, false, {}, share)).toBe('Agents have no access to this note.');
        expect(shareRefusal(optedIn, 'write', false, {}, share)).toBe('Agents have no access to this note.');
        expect(shareRefusal(optedIn, 'read', true, {}, share)).toBe('The note is read-only for agents.');
        expect(shareRefusal(GRANTS, 'write', true, {}, share)).toMatch(/Let agents ask to share notes/);
        expect(shareRefusal(optedIn, 'write', true, {}, share)).toBeUndefined();
        // Making a public note private needs no opt-in
        expect(shareRefusal(GRANTS, 'write', true, { isPublic: true }, { ...share, access: 'private' })).toBeUndefined();
    });
});

describe('agentChanges', () => {
    it('is the fields an agent changed on the copy', () => {
        const base = agentFields({ title: 'T', tags: ['a'], folderId: 'work' });
        expect(agentChanges(base, base)).toEqual({});
        expect(agentChanges(base, { ...base, title: 'U', archivalStatus: 2 })).toEqual({ title: 'U', archivalStatus: 2 });
        expect(agentChanges(base, agentFields({ title: 'T', folderId: 'work', tags: ['a'], archivalStatus: 0 }))).toEqual({});
    });
});

import { describe, it, expect } from 'vitest';
import { EMPTY_GRANTS, READ_TERM_MS, parseGrants, needsFirstTerm, readActive, renewRead, revokeAll, setFolderAccess, stopRead, withReadTerm, type AgentGrants } from '@/lib/agent/grants';
import { EMPTY_READ_LOG, MAX_READ_LOG, appendReads, parseReadLog } from '@/lib/agent/connector';

const NOW = 1_800_000_000_000;
const granted: AgentGrants = { version: 1, folders: { f: 'read' }, notes: {} };

describe('read access term (#1559)', () => {
    it('is active with no term yet, and until the term ends', () => {
        expect(readActive(granted, NOW)).toBe(true);
        expect(readActive(renewRead(granted, NOW), NOW + READ_TERM_MS - 1)).toBe(true);
        expect(readActive(renewRead(granted, NOW), NOW + READ_TERM_MS)).toBe(false);
    });

    it('is off after stopRead and after revokeAll, which also drops every grant', () => {
        expect(readActive(stopRead(granted), NOW)).toBe(false);
        expect(stopRead(granted).folders).toEqual({ f: 'read' });
        const revoked = revokeAll();
        expect(readActive(revoked, NOW)).toBe(false);
        expect(revoked.folders).toEqual({});
        expect(revoked.notes).toEqual({});
    });

    it('starts a term on a first grant, keeps a running one, and restarts an ended one', () => {
        const first = withReadTerm(setFolderAccess(EMPTY_GRANTS, 'f', 'read'), 'read', NOW);
        expect(first.readUntil).toBe(NOW + READ_TERM_MS);
        expect(withReadTerm(first, 'read', NOW + 1000).readUntil).toBe(first.readUntil);
        expect(withReadTerm(stopRead(first), 'write', NOW + 1000).readUntil).toBe(NOW + 1000 + READ_TERM_MS);
    });

    it('never switches read access back on by setting an access to none', () => {
        const off = stopRead(granted);
        expect(withReadTerm(setFolderAccess(off, 'f', 'none'), 'none', NOW).readUntil).toBe(0);
        expect(withReadTerm(off, null, NOW).readUntil).toBe(0);
    });

    it('gives grants from before terms existed a first term, and empty grants none', () => {
        expect(needsFirstTerm(granted)).toBe(true);
        expect(needsFirstTerm(renewRead(granted, NOW))).toBe(false);
        expect(needsFirstTerm(stopRead(granted))).toBe(false);
        expect(needsFirstTerm(EMPTY_GRANTS)).toBe(false);
    });

    it('survives a save and load', () => {
        expect(parseGrants(JSON.parse(JSON.stringify(stopRead(granted)))).readUntil).toBe(0);
        expect(parseGrants({ ...granted, readUntil: 'soon' }).readUntil).toBeUndefined();
    });
});

describe('read log (#1559)', () => {
    it('keeps only note ids and times, even if the file holds more', () => {
        const log = parseReadLog({ version: 1, reads: [{ noteId: 'a', at: 1, content: 'secret body' }, { noteId: 5 }] });
        expect(log.reads).toEqual([{ noteId: 'a', at: 1 }]);
        expect(JSON.stringify(appendReads(log, ['b'], 2))).not.toContain('secret');
    });

    it('rolls over at its cap, dropping the oldest', () => {
        let log = EMPTY_READ_LOG;
        for (let i = 0; i < MAX_READ_LOG + 50; i++) log = appendReads(log, [`n${i}`], i);
        expect(log.reads).toHaveLength(MAX_READ_LOG);
        expect(log.reads[0].noteId).toBe('n50');
        expect(log.reads.at(-1)?.noteId).toBe(`n${MAX_READ_LOG + 49}`);
        expect(parseReadLog({ version: 1, reads: Array.from({ length: 1000 }, (_, i) => ({ noteId: `n${i}`, at: i })) }).reads).toHaveLength(MAX_READ_LOG);
    });

    it('is empty for anything that is not a log', () => {
        expect(parseReadLog(null)).toBe(EMPTY_READ_LOG);
        expect(parseReadLog({ version: 2, reads: [] })).toBe(EMPTY_READ_LOG);
    });
});

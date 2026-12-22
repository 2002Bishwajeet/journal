/** #1332: the securityFloor desktop-release.yml writes into latest.json. */
import { describe, expect, it } from 'vitest';
import { withSecurityFloor } from '../../scripts/security-floor.mjs';

const manifest = { version: '2.71.0', platforms: {} };

describe('securityFloor', () => {
    it('is a security release\'s own version', () => {
        const out = withSecurityFloor(manifest, { security: true, earlier: [{ securityFloor: '2.60.0' }] });
        expect(out).toMatchObject({ security: true, securityFloor: '2.71.0' });
    });

    it("is the earlier releases' floor on any other release", () => {
        const out = withSecurityFloor(manifest, { security: false, earlier: [{ securityFloor: '2.70.0', security: true }] });
        expect(out).toEqual({ ...manifest, securityFloor: '2.70.0' });
    });

    it('is absent without an earlier release or floor', () => {
        expect(withSecurityFloor(manifest, { security: false })).toEqual(manifest);
        expect(withSecurityFloor(manifest, { security: false, earlier: [{}] })).toEqual(manifest);
    });

    it('never drops when a draft is finished after a newer release shipped', () => {
        const next = withSecurityFloor({ version: '2.72.0' }, { security: false, earlier: [{}, { securityFloor: '2.70.0' }, { securityFloor: '2.9.0' }] });
        expect(next.securityFloor).toBe('2.70.0');
        const late = withSecurityFloor({ version: '2.70.0' }, { security: true, earlier: [{ securityFloor: '2.71.0' }] });
        expect(late).toMatchObject({ security: true, securityFloor: '2.71.0' });
    });

    it('keeps a mark the file already has', () => {
        const out = withSecurityFloor({ ...manifest, security: true }, { security: false });
        expect(out).toMatchObject({ security: true, securityFloor: '2.71.0' });
    });
});

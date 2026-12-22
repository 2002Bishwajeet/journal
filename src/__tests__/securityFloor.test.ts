/** #1332: the securityFloor desktop-release.yml writes into latest.json. */
import { describe, expect, it } from 'vitest';
import { withSecurityFloor } from '../../scripts/security-floor.mjs';

const manifest = { version: '2.71.0', platforms: {} };

describe('securityFloor', () => {
    it('is a security release\'s own version', () => {
        const out = withSecurityFloor(manifest, { security: true, previous: { securityFloor: '2.60.0' } });
        expect(out).toMatchObject({ security: true, securityFloor: '2.71.0' });
    });

    it("is the previous release's floor on any other release", () => {
        const out = withSecurityFloor(manifest, { security: false, previous: { securityFloor: '2.70.0', security: true } });
        expect(out).toEqual({ ...manifest, securityFloor: '2.70.0' });
    });

    it('is absent without a previous release or floor', () => {
        expect(withSecurityFloor(manifest, { security: false })).toEqual(manifest);
        expect(withSecurityFloor(manifest, { security: false, previous: {} })).toEqual(manifest);
    });

    it('keeps a mark the file already has', () => {
        const out = withSecurityFloor({ ...manifest, security: true }, { security: false });
        expect(out).toMatchObject({ security: true, securityFloor: '2.71.0' });
    });
});

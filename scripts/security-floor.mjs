#!/usr/bin/env node
// Writes the security fields into a release's latest.json, for desktop-release.yml (#1316, #1332):
//   SECURITY=true|false node scripts/security-floor.mjs latest.json [previous-latest.json]
// `security` marks a security release. `securityFloor` is the newest one's version: a security
// release sets its own, any other release copies the previous release's.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function withSecurityFloor(manifest, { security, previous }) {
    if (security || manifest.security === true) {
        return { ...manifest, security: true, securityFloor: manifest.version };
    }
    // A missing floor is left out of the JSON.
    return { ...manifest, securityFloor: previous?.securityFloor };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [file, previousFile] = process.argv.slice(2);
    const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
    const out = withSecurityFloor(read(file), {
        security: process.env.SECURITY === 'true',
        previous: previousFile && read(previousFile),
    });
    writeFileSync(file, JSON.stringify(out, null, 2));
}

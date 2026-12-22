#!/usr/bin/env node
// Writes the security fields into a release's latest.json, for desktop-release.yml (#1316, #1332):
//   SECURITY=true|false node scripts/security-floor.mjs latest.json [earlier-latest.json...]
// `security` marks a security release. `securityFloor` is the newest one's version: the highest of
// the earlier releases' floors and a security release's own version. The highest, not the last
// one's: a draft can be finished after a newer release shipped, and the floor must never drop.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

export function withSecurityFloor(manifest, { security, earlier = [] }) {
    const marked = security || manifest.security === true;
    const floors = earlier.map((release) => release.securityFloor).filter(Boolean);
    if (marked) floors.push(manifest.version);
    const securityFloor = floors.sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).at(-1);
    return { ...manifest, ...(marked && { security: true }), securityFloor };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
    const [file, ...earlier] = process.argv.slice(2);
    const read = (path) => JSON.parse(readFileSync(path, 'utf8'));
    const out = withSecurityFloor(read(file), {
        security: process.env.SECURITY === 'true',
        earlier: earlier.map(read),
    });
    writeFileSync(file, JSON.stringify(out, null, 2));
}

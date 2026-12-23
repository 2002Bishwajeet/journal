import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';

const read = (path: string) => readFileSync(new URL(`../../.github/${path}`, import.meta.url), 'utf8');

// actions/* and local ./ actions may keep tags; everything else needs `@<commit sha> # <version>`.
const unpinned = (workflow: string) =>
    workflow
        .split('\n')
        .filter((line) => /^[\s-]*uses:/.test(line))
        .filter((line) => !/uses:\s*(actions\/|\.\/)/.test(line))
        .filter((line) => !/@[0-9a-f]{40}\s+#\s*\S/.test(line));

describe('release and deploy workflows', () => {
    it.each(['desktop-release', 'ios-release', 'android-release', 'deploy-cloudflare'])(
        '%s pins every third-party action to a commit with its version',
        (name) => {
            expect(unpinned(read(`workflows/${name}.yml`))).toEqual([]);
        }
    );

    it.each([
        '        uses: owner/action@v1',
        '      - uses: owner/action@0123456 # v1.0.0',
        `        uses: owner/action@${'a'.repeat(40)}`,
    ])('reports an action that is not fully pinned: %s', (line) => {
        expect(unpinned(line)).toEqual([line]);
    });

    it('Dependabot updates github-actions', () => {
        expect(read('dependabot.yml')).toMatch(/package-ecosystem: "github-actions"/);
    });
});

/**
 * #1642: the E2E workflow splits each suite across the shard matrix. A shard count that
 * disagrees with the matrix or the weights drops or repeats specs.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const workflow = readFileSync(new URL('../../.github/workflows/e2e.yml', import.meta.url), 'utf8');

describe('the E2E shard split', () => {
    const shards = /^ {8}shard: \[([\d, ]+)\]/m.exec(workflow)![1].split(', ').map(Number);

    it('gives every hermetic shard in the matrix one weight', () => {
        const total = Number(/npm run e2e -- --shard=\$\{\{ matrix\.shard \}\}\/(\d+)/.exec(workflow)![1]);
        const weights = /PWTEST_SHARD_WEIGHTS: '([\d:]+)'/.exec(workflow)![1].split(':').map(Number);

        expect(shards).toEqual(Array.from({ length: total }, (_, i) => i + 1));
        expect(weights).toHaveLength(total);
        expect(weights.every((w) => w > 0)).toBe(true);
    });

    it('runs each mobile half and the edge suite once', () => {
        const mobile = [...workflow.matchAll(/^ {12}mobile: (\d+)$/gm)].map((m) => Number(m[1]));

        expect(mobile).toEqual([1, 2]);
        expect(workflow).toContain('--shard=${{ matrix.mobile }}/2');
        expect(workflow.match(/^ {12}edge: true$/gm)).toHaveLength(1);
    });
});

import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// #1700: with "Reduce motion" on, a still spinner looks like a stuck app.
const CSS = readFileSync('src/index.css', 'utf8');
const start = CSS.indexOf('@media (prefers-reduced-motion: reduce) {\n  *,');
const block = CSS.slice(start, CSS.indexOf('\n}', start));
const rule = (selector: string) => block.slice(block.indexOf(`${selector} {`)).split('}')[0];

describe('reduced motion', () => {
  it('stops everything but loading spinners', () => {
    expect(rule('*, *::before, *::after')).toContain('animation-iteration-count: 1 !important');
    expect(rule('.animate-spin')).toContain('animation-duration: 1s !important');
    expect(rule('.animate-spin')).toContain('animation-iteration-count: infinite !important');
  });
});

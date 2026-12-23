import { globSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

// #1700: secondary text reads at 4.5:1 (WCAG AA) in the light theme: a dark enough --muted-foreground, never faded.
const CSS = readFileSync('src/index.css', 'utf8');
const light = CSS.slice(CSS.indexOf('\n:root {'), CSS.indexOf('\n.dark {'));
const token = (name: string) => light.match(new RegExp(`${name}: (#[0-9a-fA-F]{6});`))![1];

const luminance = (hex: string) => {
  const [r, g, b] = [1, 3, 5]
    .map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
    .map((c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const contrast = (a: string, b: string) => {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
};

describe('muted text', () => {
  it.each(['--background', '--card', '--popover', '--muted'])('has a contrast of at least 4.5:1 on %s in the light theme', (surface) => {
    expect(contrast(token('--muted-foreground'), token(surface))).toBeGreaterThanOrEqual(4.5);
  });

  it('is never faded: use text-muted-foreground without an opacity (icons and separators may have one)', () => {
    // An HTML element's own text, or a placeholder. Icons are components (<Lock className=…>).
    const faded = /<(?:p|span|div|button|a|li|label|h\d)\b[^>]*\btext-muted-foreground\/\d|placeholder:text-muted-foreground\/\d/g;
    const found = globSync('src/**/*.tsx')
      // Its two are the "+" between keys
      .filter((file) => !file.endsWith('KeyboardShortcutsModal.tsx'))
      .flatMap((file) => [...readFileSync(file, 'utf8').matchAll(faded)].map(([match]) => `${file}: ${match}`));
    expect(found).toEqual([]);
  });
});

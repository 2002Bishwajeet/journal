import type { Locator, Page } from '@playwright/test';
import { test, expect, waitForAppReady } from '../fixtures';
import { activeEditor, createNote, mermaidFrame, waitForNoteSaved } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';

// #1525: a tall `flowchart TD` block is as tall as its drawing, so the paragraph after it starts
// below the diagram, and every node and edge label is drawn in its place.

const FLOWCHART = [
  'flowchart TD',
  '    T[Token held by your app] -->|SHA-256| R[Token record lookup]',
  '    T -->|HMAC-SHA-256| K[Wrapping key]',
  '    R --> WK[Wrapped grant key]',
  '    WK --> U[AES-KW unwrap]',
  '    K --> U',
  '    U --> G[Grant key]',
  '    G -->|AES-256-GCM decrypt| P[Identity, Homebase app token, shared secret]',
].join('\n');
const NODES = ['Token held by your app', 'Token record lookup', 'Wrapping key', 'Wrapped grant key', 'AES-KW unwrap', 'Grant key', 'Identity, Homebase app token, shared secret'];
const EDGES = ['SHA-256', 'HMAC-SHA-256', 'AES-256-GCM decrypt'];

type Box = { left: number; top: number; right: number; bottom: number };

/** Each label's box and the box of the shape it belongs to, in the frame's coordinates. */
async function drawnLabels(block: Locator) {
  return mermaidFrame(block)
    .locator('body')
    .evaluate(() => {
      const box = (el: Element): Box => {
        const { left, top, right, bottom } = el.getBoundingClientRect();
        return { left, top, right, bottom };
      };
      const svg = document.querySelector('#journal-mermaid svg')!;
      return {
        svg: box(svg),
        page: document.documentElement.getBoundingClientRect().height,
        nodes: [...svg.querySelectorAll('g.node')].map((node) => ({
          text: (node.querySelector('.label')?.textContent ?? '').trim(),
          label: box(node.querySelector('.label')!),
          shape: box(node.firstElementChild!),
        })),
        edges: [...svg.querySelectorAll('g.edgeLabel')]
          .map((label) => ({ text: (label.textContent ?? '').trim(), label: box(label) }))
          .filter(({ text }) => text),
      };
    });
}

const overlaps = (a: Box, b: Box) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
const inside = (a: Box, b: Box) => a.left >= b.left - 1 && a.right <= b.right + 1 && a.top >= b.top - 1 && a.bottom <= b.bottom + 1;

/** The diagram is drawn in full, inside its block, and the paragraph after it starts below it. */
async function expectFits(app: Page, where: string): Promise<void> {
  const editor = activeEditor(app);
  const block = editor.locator('[data-live-block="mermaid"]');
  await block.scrollIntoViewIfNeeded();
  const page = mermaidFrame(block);
  await expect(page.locator('svg[id^="mermaid-"]')).toBeVisible({ timeout: 30_000 });

  // Every label is drawn inside its own node, and no edge label sits on a node.
  const drawn = await drawnLabels(block);
  console.log(`#1525 ${where} drawing: ${JSON.stringify(drawn)}`);
  expect(drawn.nodes.map(({ text }) => text).sort()).toEqual([...NODES].sort());
  for (const node of drawn.nodes) {
    expect(node.label.right - node.label.left, node.text).toBeGreaterThan(10);
    expect(inside(node.label, node.shape), `${node.text} is inside its node`).toBe(true);
  }
  expect(drawn.edges.map(({ text }) => text).sort()).toEqual([...EDGES].sort());
  for (const edge of drawn.edges) {
    for (const node of drawn.nodes) expect(overlaps(edge.label, node.shape), `${edge.text} is clear of ${node.text}`).toBe(false);
  }

  // The block is as tall as the page in its frame, and the paragraph starts below the drawing.
  await expect(async () => {
    const { svg, page: pageHeight } = await drawnLabels(block);
    const frame = (await block.locator('iframe').boundingBox())!;
    const preview = (await block.locator('.flow-root > div').boundingBox())!;
    const paragraph = (await editor.getByText('The paragraph after the diagram.').boundingBox())!;
    expect(frame.y + svg.bottom).toBeLessThanOrEqual(preview.y + preview.height + 1);
    expect(pageHeight).toBeLessThanOrEqual(frame.height + 1);
    expect(paragraph.y).toBeGreaterThanOrEqual(frame.y + svg.bottom);
  }).toPass();

  await app.mouse.move(0, 0);
  await page.locator('body').evaluate(() => new Promise<void>((painted) => requestAnimationFrame(() => requestAnimationFrame(() => painted()))));
  await block.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await app.screenshot({ path: test.info().outputPath(`mermaid-tall-flowchart-${where}.png`) });
}

test('a tall flowchart fits its block and draws every label', async ({ app }) => {
  await app.setViewportSize({ width: 1280, height: 900 });
  await createNote(app, { title: `Mermaid tall ${Date.now()}`, body: 'A tall flowchart, then a paragraph.' });
  const editor = activeEditor(app);
  await app.keyboard.press('Enter');
  await assertTestOrigin(app);
  await editor.evaluate(
    (el, pasted) => {
      const data = new DataTransfer();
      data.setData('text/html', pasted);
      data.setData('text/plain', '');
      el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
    },
    `<pre><code class="language-mermaid">${FLOWCHART.replace(/>/g, '&gt;')}</code></pre><p>The paragraph after the diagram.</p>`,
  );
  await expectFits(app, '1280');

  // Drawn again in each look: the old drawing is still on the page while the new one is measured.
  await app.emulateMedia({ colorScheme: 'dark' });
  await expect(app.locator('html')).toHaveClass(/dark/);
  await app.emulateMedia({ colorScheme: 'light' });
  await expect(app.locator('html')).not.toHaveClass(/dark/);
  await expectFits(app, '1280-redrawn');

  // Opened again, as a note from storage is: the frame loads with the note.
  await waitForNoteSaved(app);
  await app.reload();
  await waitForAppReady(app);
  await expectFits(app, '1280-reloaded');

  await app.setViewportSize({ width: 390, height: 844 });
  await expectFits(app, '390');
});

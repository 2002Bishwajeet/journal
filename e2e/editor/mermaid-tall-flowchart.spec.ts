import type { Locator, Page } from '@playwright/test';
import { test, expect, waitForAppReady, withFencedPage } from '../fixtures';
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
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const EDGES = ['SHA-256', 'HMAC-SHA-256', 'AES-256-GCM decrypt'];

type Box = { left: number; top: number; right: number; bottom: number };

/**
 * Where each label's text is drawn and the box of the shape it belongs to, in the frame's
 * coordinates. The text's box is that of its glyphs (a range over each text node, or the svg
 * <text> it is in), not the <foreignObject> mermaid sized from its own measurement: text drawn
 * outside that box is cut off, so for an HTML label it has to be inside it too.
 */
async function drawnLabels(block: Locator) {
  return mermaidFrame(block)
    .locator('body')
    .evaluate(() => {
      const box = ({ left, top, right, bottom }: DOMRect | Box): Box => ({ left, top, right, bottom });
      const drawnText = (label: Element): Box | null => {
        const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
        let drawn: Box | null = null;
        for (let text = walker.nextNode(); text; text = walker.nextNode()) {
          if (!text.textContent?.trim()) continue;
          const range = document.createRange();
          range.selectNodeContents(text);
          let rect = box(range.getBoundingClientRect());
          // A range over svg text can have no box: the <text> element's is that of its glyphs.
          if (rect.right - rect.left < 1 && text.parentElement instanceof SVGElement) rect = box(text.parentElement.closest('text')!.getBoundingClientRect());
          drawn = drawn
            ? { left: Math.min(drawn.left, rect.left), top: Math.min(drawn.top, rect.top), right: Math.max(drawn.right, rect.right), bottom: Math.max(drawn.bottom, rect.bottom) }
            : rect;
        }
        return drawn;
      };
      const clip = (label: Element) => {
        const object = label.querySelector('foreignObject');
        return object ? box(object.getBoundingClientRect()) : null;
      };
      const svg = document.querySelector('#journal-mermaid svg')!;
      return {
        svg: box(svg.getBoundingClientRect()),
        page: document.documentElement.getBoundingClientRect().height,
        nodes: [...svg.querySelectorAll('g.node')].map((node) => {
          const label = node.querySelector('.label')!;
          return { text: (label.textContent ?? '').trim(), drawn: drawnText(label), clip: clip(label), shape: box(node.firstElementChild!.getBoundingClientRect()) };
        }),
        edges: [...svg.querySelectorAll('g.edgeLabel')]
          .map((label) => ({ text: (label.textContent ?? '').trim(), drawn: drawnText(label), clip: clip(label) }))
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

  // Every label's text is drawn inside its own node, and no edge label's text sits on a node.
  const drawn = await drawnLabels(block);
  // An svg text label is wrapped in a <tspan> a line, with no space between them.
  const words = (texts: string[]) => texts.map((text) => text.replace(/\s+/g, '')).sort();
  expect(words(drawn.nodes.map(({ text }) => text))).toEqual(words(NODES));
  for (const node of drawn.nodes) {
    expect(node.drawn, `${node.text} is drawn`).not.toBeNull();
    expect(node.drawn!.right - node.drawn!.left, node.text).toBeGreaterThan(10);
    expect(inside(node.drawn!, node.shape), `${node.text} is inside its node`).toBe(true);
    if (node.clip) expect(inside(node.drawn!, node.clip), `${node.text} is not cut off`).toBe(true);
  }
  expect(words(drawn.edges.map(({ text }) => text))).toEqual(words(EDGES));
  for (const edge of drawn.edges) {
    expect(edge.drawn, `${edge.text} is drawn`).not.toBeNull();
    if (edge.clip) expect(inside(edge.drawn!, edge.clip), `${edge.text} is not cut off`).toBe(true);
    for (const node of drawn.nodes) expect(overlaps(edge.drawn!, node.shape), `${edge.text} is clear of ${node.text}`).toBe(false);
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

async function drawsTallFlowchart(app: Page): Promise<void> {
  // Four drawings and a reload of the app: more than the default 30 s on a busy runner.
  test.slow();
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
}

test('a tall flowchart fits its block and draws every label', async ({ app }) => drawsTallFlowchart(app));

// WebKit draws mermaid's labels as svg text (#1525). This browser is not WebKit, but its frames
// take the label kind from the user agent, so the svg text labels are laid out and checked here.
test('a tall flowchart with svg text labels, as WebKit draws it, fits its block too', async ({ browser }) =>
  withFencedPage(browser, { storageState: 'e2e/fixtures/hermetic-auth.json', userAgent: SAFARI }, async (app) => {
    await app.goto('/');
    await assertTestOrigin(app);
    await waitForAppReady(app);
    await drawsTallFlowchart(app);
    // No label is HTML in a <foreignObject>.
    await expect(mermaidFrame(activeEditor(app).locator('[data-live-block="mermaid"]')).locator('foreignObject')).toHaveCount(0);
  }));

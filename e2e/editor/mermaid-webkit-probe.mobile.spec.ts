import { test, waitForAppReady, withFencedPage } from '../fixtures';
import { activeEditor, createNote, mermaidFrame } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';

// TEMPORARY probe for #1624: how does a real WebKit draw HTML labels and svg text labels?
const TALL = ['flowchart TD', '  T[Token held by your app] -->|SHA-256| R[Token record lookup]', '  T -->|HMAC-SHA-256| K[Wrapping key]', '  R --> WK[Wrapped grant key]', '  WK --> U[AES-KW unwrap]', '  K --> U', '  U --> G[Grant key]', '  G -->|AES-256-GCM decrypt| P[Identity, Homebase app token, shared secret]'].join('\n');
const SHORT = ['flowchart LR', '  T[Token held by your app] -->|SHA-256| R[Token record lookup]'].join('\n');
const CLASS = ['classDiagram', '  class Notebook {', '    +String aVeryLongPropertyNameThatGoesOnAndOn', '    +renderTheWholeNoteWithAllItsBlocks(options) String', '  }', '  Notebook --> Page : contains many pages with long labels'].join('\n');
const STATE = ['stateDiagram-v2', '  [*] --> WaitingForTheReviewerToLookAtIt', '  WaitingForTheReviewerToLookAtIt --> Approved : the reviewer agrees with every change in the note', '  Approved --> [*]'].join('\n');
const DIAGRAMS = { tall: TALL, short: SHORT, class: CLASS, state: STATE };
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';

for (const [kind, userAgent] of [['svg', SAFARI], ['html', `${SAFARI} Chrome/131.0.0.0`]] as const) {
  test(`probe ${kind} labels`, async ({ browser }, info) => {
    test.setTimeout(180_000);
    await withFencedPage(browser, { storageState: 'e2e/fixtures/hermetic-auth.json', userAgent, viewport: { width: 1280, height: 900 }, serviceWorkers: 'block' }, async (app) => {
      await app.goto('/');
      await assertTestOrigin(app);
      await waitForAppReady(app);
      for (const [name, source] of Object.entries(DIAGRAMS)) {
        await createNote(app, { title: `Probe ${name} ${kind} ${Date.now()}`, body: 'Probe.' });
        const editor = activeEditor(app);
        await app.keyboard.press('Enter');
        await editor.evaluate((el, pasted) => {
          const data = new DataTransfer();
          data.setData('text/html', pasted);
          data.setData('text/plain', '');
          el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
        }, `<pre><code class="language-mermaid">${source.replace(/>/g, '&gt;')}</code></pre><p>After.</p>`);
        const block = editor.locator('[data-live-block="mermaid"]');
        await block.scrollIntoViewIfNeeded();
        const body = mermaidFrame(block).locator('body');
        await mermaidFrame(block).locator('svg[id^="mermaid-"]').waitFor({ timeout: 30_000 });
        await app.waitForTimeout(2000);
        const measured = await body.evaluate(() => {
          const r = (b: DOMRect) => [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)];
          const svg = document.querySelector('#journal-mermaid svg')!;
          const labels = [...svg.querySelectorAll('g.label')].filter((l) => l.textContent?.trim()).map((label) => {
            const walker = document.createTreeWalker(label, NodeFilter.SHOW_TEXT);
            const tops: number[] = [];
            for (let t = walker.nextNode(); t; t = walker.nextNode()) {
              if (!t.textContent?.trim()) continue;
              const range = document.createRange();
              range.selectNodeContents(t);
              for (const c of range.getClientRects()) if (!tops.some((top) => Math.abs(top - c.top) < 6)) tops.push(c.top);
            }
            const object = label.querySelector('foreignObject');
            const inner = object?.firstElementChild as HTMLElement | null | undefined;
            const rows = [...label.querySelectorAll('tspan.text-outer-tspan')].filter((s) => s.textContent?.trim()).length;
            const shape = label.closest('g.node')?.firstElementChild;
            return {
              text: label.textContent!.trim().slice(0, 30),
              lines: object ? tops.length : rows,
              box: r((inner ?? label).getBoundingClientRect()),
              clip: object ? r(object.getBoundingClientRect()) : undefined,
              shape: shape ? r(shape.getBoundingClientRect()) : undefined,
            };
          });
          return { htmlLabels: svg.querySelectorAll('foreignObject').length, svg: r(svg.getBoundingClientRect()), page: Math.round(document.documentElement.getBoundingClientRect().height), labels };
        });
        const frame = await block.locator('iframe').boundingBox();
        console.log(`PROBE ${info.project.name} ${kind} ${name} frame=${Math.round(frame!.height)} ${JSON.stringify(measured)}`);
        await block.evaluate((el) => el.scrollIntoView({ block: 'start' }));
        await app.screenshot({ path: `probe/${info.project.name}-${kind}-${name}.png` });
      }
    });
  });
}

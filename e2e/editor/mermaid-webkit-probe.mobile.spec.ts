import { devices, type Page } from '@playwright/test';
import { test, waitForAppReady, withFencedPage } from '../fixtures';
import { activeEditor, createNote, mermaidFrame, waitForNoteSaved } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';

// TEMPORARY probe for #1624: does a real WebKit mis-draw HTML labels of the tall flowchart (#1525)?
const TALL = ['flowchart TD', '  T[Token held by your app] -->|SHA-256| R[Token record lookup]', '  T -->|HMAC-SHA-256| K[Wrapping key]', '  R --> WK[Wrapped grant key]', '  WK --> U[AES-KW unwrap]', '  K --> U', '  U --> G[Grant key]', '  G -->|AES-256-GCM decrypt| P[Identity, Homebase app token, shared secret]'].join('\n');
const SAFARI = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15';
const { defaultBrowserType: _engine, ...iphone } = devices['iPhone 15'];

async function report(app: Page, step: string) {
  const block = activeEditor(app).locator('[data-live-block="mermaid"]');
  await block.scrollIntoViewIfNeeded();
  await mermaidFrame(block).locator('svg[id^="mermaid-"]').waitFor({ timeout: 30_000 });
  await app.waitForTimeout(2000);
  const m = await mermaidFrame(block).locator('body').evaluate(() => {
    const svg = document.querySelector('#journal-mermaid svg')!;
    const bad: string[] = [];
    const nodes = [...svg.querySelectorAll('g.node')].map((n) => n.firstElementChild!.getBoundingClientRect());
    for (const label of svg.querySelectorAll('g.label')) {
      const text = label.textContent?.trim();
      if (!text) continue;
      const range = document.createRange();
      range.selectNodeContents(label.querySelector('foreignObject')?.firstElementChild ?? label);
      const t = range.getBoundingClientRect();
      const shape = label.closest('g.node')?.firstElementChild?.getBoundingClientRect();
      if (t.width < 10) bad.push(`empty ${text}`);
      if (shape && (t.left < shape.left - 1 || t.right > shape.right + 1 || t.top < shape.top - 1 || t.bottom > shape.bottom + 1)) bad.push(`outside ${text}`);
      if (!shape && nodes.some((n) => t.left < n.right - 1 && n.left < t.right - 1 && t.top < n.bottom - 1 && n.top < t.bottom - 1)) bad.push(`overlap ${text}`);
    }
    const s = svg.getBoundingClientRect();
    return { html: svg.querySelectorAll('foreignObject').length, bottom: Math.round(s.bottom), width: Math.round(s.width), page: Math.round(document.documentElement.getBoundingClientRect().height), bad };
  });
  const frame = await block.locator('iframe').boundingBox();
  console.log(`PROBE ${process.platform} ${step} frame=${Math.round(frame!.height)} ${JSON.stringify(m)}`);
  await block.evaluate((el) => el.scrollIntoView({ block: 'start' }));
  await app.screenshot({ path: `probe/${process.platform}-${step}.png` });
}

for (const [kind, options] of [
  ['desktop', { userAgent: `${SAFARI} Chrome/131.0.0.0`, viewport: { width: 1280, height: 900 } }],
  ['iphone', { ...iphone, userAgent: `${iphone.userAgent} Chrome/131.0.0.0` }],
] as const) {
  test(`probe html labels ${kind}`, async ({ browser }) => {
    test.setTimeout(180_000);
    await withFencedPage(browser, { storageState: 'e2e/fixtures/hermetic-auth.json', serviceWorkers: 'block', ...options }, async (app) => {
      await app.goto('/');
      await assertTestOrigin(app);
      await waitForAppReady(app);
      if (kind === 'iphone') await app.getByRole('navigation', { name: 'Folders' }).getByRole('button', { name: 'Main' }).tap();
      if (kind === 'iphone') {
        await app.getByRole('button', { name: 'New note', exact: true }).tap();
        await activeEditor(app).tap();
      } else {
        await createNote(app, { title: `Probe ${kind} ${Date.now()}`, body: 'Probe.' });
        await app.keyboard.press('Enter');
      }
      await activeEditor(app).evaluate((el, pasted) => {
        const data = new DataTransfer();
        data.setData('text/html', pasted);
        data.setData('text/plain', '');
        el.dispatchEvent(new ClipboardEvent('paste', { clipboardData: data, bubbles: true, cancelable: true }));
      }, `<pre><code class="language-mermaid">${TALL.replace(/>/g, '&gt;')}</code></pre><p>After.</p>`);
      await report(app, `${kind}-fresh`);
      await app.emulateMedia({ colorScheme: 'dark' });
      await app.emulateMedia({ colorScheme: 'light' });
      await report(app, `${kind}-redrawn`);
      await waitForNoteSaved(app);
      await app.reload();
      await waitForAppReady(app);
      await report(app, `${kind}-reloaded`);
      if (kind === 'desktop') {
        await app.setViewportSize({ width: 390, height: 844 });
        await report(app, `${kind}-390`);
      }
    });
  });
}

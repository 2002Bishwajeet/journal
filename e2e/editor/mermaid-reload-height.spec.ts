import { test, expect } from '../fixtures';
import { activeEditor, createNote, mermaidFrame } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';

// #1611: a mermaid block that is scrolled away (its frame unloaded) and back keeps its box
// height while the frame reloads, so the note does not jump as the diagram is drawn again.

const DIAGRAM = ['graph TD', '  A[Start] --> B{Choose}', '  B -->|one| C[First]', '  B -->|two| D[Second]', '  C --> E[End]', '  D --> E'].join('\n');
const FILLER = Array.from({ length: 60 }, (_, i) => `<p>Filler paragraph ${i + 1} to scroll the diagram out of view.</p>`).join('');

test('mermaid block keeps its height after it is scrolled away and back', async ({ app }) => {
  await app.setViewportSize({ width: 1280, height: 700 });
  await createNote(app, { title: `Mermaid reload ${Date.now()}`, body: 'Diagram then filler.' });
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
    `<pre><code class="language-mermaid">${DIAGRAM}</code></pre>${FILLER}`,
  );

  const block = editor.locator('[data-live-block="mermaid"]');
  await block.scrollIntoViewIfNeeded();
  await expect(mermaidFrame(block).locator('svg[id^="mermaid-"]')).toBeVisible({ timeout: 30_000 });
  const preview = block.locator('[data-live-block-preview], .flow-root > div').first();
  const before = (await preview.boundingBox())!.height;
  expect(before).toBeGreaterThan(100);

  // Away (the frame unloads once it is far from the viewport), then back.
  await editor.getByText('Filler paragraph 60 ').scrollIntoViewIfNeeded();
  await expect(block.locator('iframe')).toHaveCount(0);
  await block.scrollIntoViewIfNeeded();
  await expect(block.locator('iframe')).toHaveCount(1);
  // While the frame reloads, the box never shrinks.
  for (let i = 0; i < 10; i++) {
    expect((await preview.boundingBox())!.height).toBeGreaterThanOrEqual(before - 1);
    await app.waitForTimeout(100);
  }
  await expect(mermaidFrame(block).locator('svg[id^="mermaid-"]')).toBeVisible({ timeout: 30_000 });
  expect(Math.abs((await preview.boundingBox())!.height - before)).toBeLessThanOrEqual(1);
});

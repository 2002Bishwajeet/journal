import { test, expect, waitForAppReady } from '../fixtures';
import { activeEditor, pastePlainText } from '../support/actions';
import { withMobilePage } from '../support/mobile';

// #1527: WebKit paints a frame opaque (white) when its colour scheme is not that of the app
// around it, and a frame's prefers-color-scheme follows the OS. mobile-webkit is the run that
// can fail here.

const SOURCE = '<style>:root{color-scheme:light dark}</style><p style="height: 200px">A block with its own colour scheme</p>';

test("html block: a block's own color-scheme does not turn the frame white", async ({ browser }) => {
  await withMobilePage(
    browser,
    async (page) => {
      // App dark, OS light.
      await page.evaluate(() => localStorage.setItem('journal-theme-preference', 'dark'));
      await page.reload();
      await waitForAppReady(page);
      await expect(page.locator('html')).toHaveClass(/dark/);

      await page.getByRole('navigation', { name: 'Folders' }).getByRole('button', { name: 'Main' }).tap();
      await page.getByRole('button', { name: 'New note', exact: true }).tap();
      await activeEditor(page).tap();
      await pastePlainText(page, '```html\n' + SOURCE + '\n```');

      const iframe = activeEditor(page).locator('[data-live-block="html"] iframe');
      const frame = iframe.contentFrame();
      await expect(frame.getByText('A block with its own colour scheme')).toBeVisible();
      await iframe.scrollIntoViewIfNeeded();
      await frame.locator('body').evaluate(() => new Promise<void>((painted) => requestAnimationFrame(() => requestAnimationFrame(() => painted()))));
      await expect(frame.locator('html')).toHaveCSS('color-scheme', 'dark');

      // The computed background is transparent either way, so read what was painted: a
      // pixel near the bottom right corner, where the block draws nothing.
      const png = (await iframe.screenshot({ path: test.info().outputPath('color-scheme-dark-app-light-os.png') })).toString('base64');
      const backdrop = await page.evaluate(async (data) => {
        const bytes = Uint8Array.from(atob(data), (c) => c.charCodeAt(0));
        const bitmap = await createImageBitmap(new Blob([bytes], { type: 'image/png' }));
        const context = new OffscreenCanvas(bitmap.width, bitmap.height).getContext('2d')!;
        context.drawImage(bitmap, 0, 0);
        return [...context.getImageData(bitmap.width - 4, bitmap.height - 4, 1, 1).data.slice(0, 3)];
      }, png);
      expect(Math.max(...backdrop), `backdrop rgb(${backdrop.join(', ')})`).toBeLessThan(128);
    },
    { colorScheme: 'light' },
  );
});

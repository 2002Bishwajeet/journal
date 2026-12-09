import type { Locator } from '@playwright/test';
import { test, expect } from '../fixtures';

// #1597: private notes explained on the home page ("Where your notes live" and the FAQ) and the agents page.
// Each part at 1280 and 390, light and dark, saved for the PR.

const VIEWPORTS = [
  { name: 'desktop', width: 1280, height: 800 },
  { name: 'phone', width: 390, height: 844 },
];

async function shoot(part: Locator, name: string) {
  // On a phone the part is taller than the screen: scroll past each reveal in it once, so every one has run.
  for (const reveal of await part.locator('[data-reveal]').all()) await reveal.scrollIntoViewIfNeeded();
  await expect(part.locator('[data-reveal]:not(.in)')).toHaveCount(0);
  await part.scrollIntoViewIfNeeded();
  await part.screenshot({ path: test.info().outputPath(`${name}.png`), animations: 'disabled' });
}

for (const colorScheme of ['light', 'dark'] as const) {
  for (const viewport of VIEWPORTS) {
    test(`private notes copy, ${colorScheme}, ${viewport.name}`, async ({ page }) => {
      await page.emulateMedia({ colorScheme });
      await page.setViewportSize(viewport);

      await page.goto('/');
      const how = page.locator('#how-it-works');
      await expect(how.locator('.step-2')).toContainText('Private notes. Turn them on');
      await shoot(how, `home-private-notes-${colorScheme}-${viewport.name}`);

      const faq = page.locator('#faq');
      await faq.getByText('Can my Homebase server read my notes?').click();
      await expect(faq.getByText('With private notes on, it can\'t even unlock the key.')).toBeVisible();
      await shoot(faq, `home-faq-private-notes-${colorScheme}-${viewport.name}`);

      await page.goto('/landing/agents');
      const grants = page.locator('#setup .setup-step').filter({ hasText: 'Grant the folders it may use' });
      await expect(grants).toContainText('Agents never get the key to your notes.');
      await grants.scrollIntoViewIfNeeded();
      await expect(grants).toHaveClass(/\bin\b/); // the step itself is the reveal
      await shoot(grants, `agents-private-notes-${colorScheme}-${viewport.name}`);
    });
  }
}

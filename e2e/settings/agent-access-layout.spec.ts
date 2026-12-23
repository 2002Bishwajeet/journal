import type { Locator } from '@playwright/test';
import { test, expect } from '../fixtures';
import { createFolder, inBothThemes, openSettingsSection, settingsPanel } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';

// #1729: Settings → Agent access reads like a page of iOS Settings. On a phone no text is
// squeezed into a narrow column, every control is a full touch target and nothing scrolls sideways.

const LONG_NAME = 'Conference talks and travel planning';

/** Texts that wrap or are cut off in a column narrower than half their card. */
const squeezedTexts = (panel: Locator) =>
  panel.evaluate((root) =>
    [...root.querySelectorAll<HTMLElement>('.rounded-xl.border *:not(option)')]
      .filter((el) => [...el.childNodes].some((n) => n.nodeType === Node.TEXT_NODE && n.textContent!.trim()))
      .flatMap((el) => {
        let box = el;
        while (getComputedStyle(box).display === 'inline') box = box.parentElement!;
        const range = document.createRange();
        range.selectNodeContents(el);
        const lines = new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
        const cut = box.scrollWidth > box.clientWidth;
        const card = box.closest('.rounded-xl.border')!;
        const narrow = box.getBoundingClientRect().width < card.getBoundingClientRect().width / 2;
        return (lines > 1 || cut) && narrow ? [el.textContent] : [];
      }),
  );

const smallTargets = (panel: Locator) =>
  panel.evaluate((root) =>
    [...root.querySelectorAll('button, a[href], select')]
      // A switch is operated through its whole row.
      .map((el) => (el.matches('[role=switch]') ? el.closest('.min-h-14')! : el))
      .map((el) => ({ name: el.getAttribute('aria-label') ?? el.textContent, rect: el.getBoundingClientRect() }))
      .filter(({ rect }) => rect.width < 44 || Math.round(rect.height) < 44)
      .map(({ name }) => name),
  );

test('the page is easy to read at 390 and 1280 px', async ({ app }) => {
  test.setTimeout(90_000);
  await app.setViewportSize({ width: 1280, height: 800 });
  await assertTestOrigin(app);
  await createFolder(app, LONG_NAME);

  // Canned drive answers: no grants file yet, and a save that never returns, so the
  // choice stays on screen as the optimistic update.
  await app.route('**/files/by-uid/*/header**', (route) => {
    const origin = route.request().headers()['origin'] ?? '*';
    return route.fulfill({
      status: route.request().method() === 'OPTIONS' ? 204 : 404,
      headers: {
        'access-control-allow-origin': origin,
        'access-control-allow-credentials': 'true',
        'access-control-allow-headers': '*',
      },
    });
  });
  await app.route(/\/api\/v2\/drives\/[^/]+\/files(\?|$)/, () => {});

  await app.getByRole('button', { name: 'Settings' }).click();
  const dialog = app.getByRole('dialog');
  const panel = settingsPanel(dialog);

  // The dialog stays open: narrowing the window swaps in the phone's pages. The phone
  // window is tall enough to show the whole page.
  for (const { width, height } of [{ width: 1280, height: 2400 }, { width: 390, height: 2400 }]) {
    await app.setViewportSize({ width, height });
    await openSettingsSection(dialog, 'Agent access');
    await dialog.getByLabel('Agent access for Main').selectOption('write');
    await expect(dialog.getByText(/^Ends .*\d{4}/)).toBeVisible();
    await dialog.getByRole('button', { name: LONG_NAME, exact: true }).click();
    await expect(dialog.getByText('No notes in this folder.')).toBeVisible();

    // The desktop dialog has a fixed height; let it grow, so one shot holds the whole page.
    if (width === 1280) await dialog.locator('[data-slot=tabs]').evaluate((el) => (el.style.height = 'auto'));
    await expect(dialog.getByRole('button', { name: 'Revoke agent access' })).toBeInViewport({ ratio: 1 });
    await inBothThemes(app, (theme) =>
      dialog.screenshot({ path: test.info().outputPath(`agent-access-page-${theme}-${width}.png`), animations: 'disabled' }),
    );

    if (width === 390) {
      expect(await squeezedTexts(panel)).toEqual([]);
      expect(await smallTargets(panel)).toEqual([]);
      // The cards clip, so each is checked as well as the page.
      const sideways = await panel.evaluate((root) =>
        [root, ...root.querySelectorAll('.rounded-xl.border')].filter((el) => el.scrollWidth > el.clientWidth).map((el) => el.textContent),
      );
      expect(sideways).toEqual([]);
    }
  }

  // Revoking asks first, and says what goes.
  await dialog.getByRole('button', { name: 'Revoke agent access' }).click();
  const confirm = app.getByRole('dialog', { name: 'Revoke agent access?' });
  await expect(confirm).toContainText('every folder and note');
  await confirm.getByRole('button', { name: 'Revoke', exact: true }).click();
  await expect(app.getByLabel('Agent access for Main')).toHaveValue('none');
  await expect(app.getByRole('switch', { name: 'Let agents read' })).not.toBeChecked();
});

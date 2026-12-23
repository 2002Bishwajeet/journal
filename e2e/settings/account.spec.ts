import { test, expect } from '../fixtures';
import { createNote, openSettingsSection, settingsPanel } from '../support/actions';

// Settings → Account (#213): identity, sync status + Sync now, honest sign-out warning.

test('desktop: opens on Account with the identity, Sync now and a sign-out dialog', async ({ app }) => {
  await app.setViewportSize({ width: 1280, height: 800 });
  await app.getByRole('button', { name: 'Settings' }).click();
  const dialog = app.getByRole('dialog');

  await expect(dialog.getByRole('tab', { name: 'Account' })).toHaveAttribute('aria-selected', 'true');
  const panel = dialog.getByRole('tabpanel');
  await expect(panel).toContainText('e2e-owner.homebase.test');
  await expect(panel.getByRole('status')).not.toBeEmpty();

  await panel.getByRole('button', { name: 'Sync now' }).click();
  await expect(panel.getByRole('status')).toContainText('waiting to sync · last synced Just now');

  await panel.getByRole('button', { name: 'Sign out' }).click();
  const confirm = app.getByRole('dialog', { name: 'Sign out?' });
  await expect(confirm).toBeVisible();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toBeHidden();
});

test('a pending change: both sign-out entry points warn it will be lost', async ({ app }) => {
  await app.setViewportSize({ width: 1280, height: 800 });
  // The hermetic backend is unreachable, so the new note stays unsynced.
  await createNote(app, { title: 'Unsynced', body: 'Not on Homebase yet' });

  await app.getByRole('button', { name: 'Settings' }).click();
  const panel = settingsPanel(app.getByRole('dialog'));
  await expect(panel.getByRole('status')).toContainText('waiting to sync');
  await expect(panel.getByRole('status')).not.toContainText('Up to date');
  // Let the dialog's open animation finish so the shot isn't translucent.
  await app.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  // Pick the theme the way a user does (Settings → Appearance), then come back
  // to Account: emulateMedia alone only flips prefers-color-scheme.
  const dialog = app.getByRole('dialog', { name: 'Settings' });
  const settle = () => app.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  for (const [theme, size] of [
    ['light', { width: 1280, height: 800 }],
    ['dark', { width: 1280, height: 800 }],
    ['light', { width: 390, height: 844 }],
  ] as const) {
    await app.setViewportSize(size);
    await openSettingsSection(dialog, 'Appearance');
    const label = theme === 'dark' ? 'Dark' : 'Light';
    // The radio is an sr-only input inside a card label; click the card.
    await dialog.getByRole('radiogroup', { name: 'Theme' }).locator('label', { hasText: label }).click();
    await expect(dialog.getByRole('radio', { name: label })).toBeChecked();
    await openSettingsSection(dialog, 'Account');
    await expect(app.locator('html')).toHaveClass(new RegExp(`\\b${theme}\\b`));
    await expect(panel.getByRole('status')).toBeVisible();
    await expect(panel.getByRole('status')).toContainText('waiting to sync');
    await settle();
    await app.screenshot({ path: test.info().outputPath(`account-status-pending-${theme}-${size.width}x${size.height}.png`) });
  }
  await app.setViewportSize({ width: 1280, height: 800 });
  await panel.getByRole('button', { name: 'Sign out' }).click();
  const confirm = app.getByRole('dialog', { name: 'Sign out?' });
  await expect(confirm).toContainText("synced yet and will be lost");
  const settingsCopy = await confirm.getByText(/will be lost/).textContent();
  await confirm.getByRole('button', { name: 'Cancel' }).click();
  await expect(confirm).toBeHidden();
  await app.keyboard.press('Escape');
  await expect(app.getByRole('dialog', { name: 'Settings' })).toBeHidden();

  await app.getByRole('button', { name: 'Log out' }).click();
  const sidebarConfirm = app.getByRole('dialog', { name: 'Sign out?' });
  await expect(sidebarConfirm.getByText(/will be lost/)).toHaveText(settingsCopy!);
  await sidebarConfirm.getByRole('button', { name: 'Cancel' }).click();
});

test('the account shows the public photo and name, on a phone and on desktop (#1728)', async ({ app }) => {
  const headers = { 'access-control-allow-origin': '*' };
  await app.context().route('https://e2e-owner.homebase.test/pub/image', (route) =>
    route.fulfill({
      contentType: 'image/png',
      headers,
      body: Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
        'base64',
      ),
    }),
  );
  await app.context().route('https://e2e-owner.homebase.test/pub/profile', (route) =>
    route.fulfill({ headers, json: { name: 'Frodo Baggins' } }),
  );
  const settle = () => app.waitForFunction(() => document.getAnimations().every((a) => a.playState !== 'running'));
  const shot = async (name: string) => {
    await settle();
    await app.screenshot({ path: test.info().outputPath(`${name}.png`) });
  };

  await app.setViewportSize({ width: 390, height: 844 });
  await app.reload();
  await app.getByRole('navigation', { name: 'Tabs' }).getByRole('button', { name: 'Settings' }).click();
  const dialog = app.getByRole('dialog');
  const row = dialog.getByRole('button', { name: /^Account, Frodo Baggins, e2e-owner\.homebase\.test/ });
  await expect(row.locator('img')).toBeVisible();
  await shot('settings-list-phone');

  await row.click();
  await expect(dialog.getByRole('region', { name: 'Account' })).toContainText('Frodo Baggins');
  await shot('settings-account-phone');

  await app.setViewportSize({ width: 1280, height: 800 });
  const panel = dialog.getByRole('tabpanel');
  await expect(panel).toContainText('Frodo Baggins');
  await shot('settings-account-desktop');
});

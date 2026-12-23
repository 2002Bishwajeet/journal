import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { createFolder, foldersNav, screenshotInBothThemes, typeInEditor, activeEditor, activeTitleInput, openNote } from '../support/actions';
import { withMobilePage } from '../support/mobile';

// #824: Share Folder and Version history are full sheets on a phone, Share Note a bottom sheet (#1593). Their
// header clears the status bar, the close button is 44 px, and the primary button sits
// above the home indicator. Back closes them. (Mark as Collaborative is part of Share Note
// since #682.) The notch is a CDP safe-area override, so these run in Chromium only.

const VIEWPORT = { width: 393, height: 852 };
const TOP_INSET = 59;
const BOTTOM_INSET = 34;

const noteRow = (page: Page) => page.locator('[data-testid=note-row]:visible');

async function notch(page: Page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('Emulation.setSafeAreaInsetsOverride', { insets: { top: TOP_INSET, bottom: BOTTOM_INSET } });
}

/** A note in Main, back on the note list. */
async function makeNote(page: Page) {
  await foldersNav(page).getByRole('button', { name: 'Main', exact: true }).tap();
  await page.getByRole('button', { name: 'New note', exact: true }).tap();
  await expect(page.getByRole('textbox', { name: 'Note title' })).toBeVisible();
  await page.getByRole('button', { name: /^Back to (?!Journal$)/ }).tap();
  await expect.poll(() => new URL(page.url()).pathname.split('/').filter(Boolean).length).toBe(1);
  await expect(noteRow(page)).toHaveCount(1);
}

async function openRowMenuItem(page: Page, name: string) {
  await noteRow(page).first().click({ button: 'right', position: { x: 12, y: 12 } });
  const menu = page.getByRole('menu');
  await expect(menu).toBeVisible();
  await menu.evaluate((el) => Promise.all(el.getAnimations().map((a) => a.finished)));
  await menu.getByRole('menuitem', { name, exact: true }).click();
}

// The sheet slides in over 300 ms. A full sheet: wait until its top edge reaches 0 (its
// animations can be cancelled when the dialog turns back into a sheet, so their
// `finished` promises reject). A bottom sheet: wait until none of its animations runs.
async function settle(page: Page, name: string, full: boolean) {
  const sheet = page.getByRole('dialog', { name });
  if (full) await expect.poll(async () => (await sheet.boundingBox())?.y).toBe(0);
  else await expect.poll(() => sheet.evaluate((el) => el.getAnimations().every((a) => a.playState !== 'running'))).toBe(true);
}

async function expectSheet(page: Page, name: string, primary?: string, full = true) {
  const sheet = page.getByRole('dialog', { name });
  await expect(sheet).toBeVisible();
  await settle(page, name, full);
  const title = (await sheet.getByRole('heading', { name }).boundingBox())!;
  expect(title.y).toBeGreaterThanOrEqual(TOP_INSET);
  const close = (await sheet.getByRole('button', { name: 'Close', exact: true }).boundingBox())!;
  expect(close.width).toBeGreaterThanOrEqual(44);
  expect(close.height).toBeGreaterThanOrEqual(44);
  if (primary) {
    const button = (await sheet.getByRole('button', { name: primary, exact: true }).boundingBox())!;
    expect(VIEWPORT.height - (button.y + button.height)).toBeLessThanOrEqual(BOTTOM_INSET + 24);
  }
}

// The sheet at 390 px, then the same state as a dialog at 1280 px, each in both themes.
// Before shots: run this on main without the sheet assertions; Share Folder is a dialog there.
async function shoot(page: Page, name: string, state: string, reopenAtDesktop?: () => Promise<void>, full = true) {
  const slug = `${name.toLowerCase().replace(/\s+/g, '-')}-${state}`;
  for (const size of [{ width: 390, height: 844 }, { width: 1280, height: 800 }]) {
    await page.setViewportSize(size);
    // The note screen remounts at desktop width, which closes a dialog opened on the phone.
    if (size.width > 1000 && reopenAtDesktop) await reopenAtDesktop();
    await expect(page.getByRole('dialog', { name })).toBeVisible();
    await screenshotInBothThemes(page, (theme) => `${slug}-${theme}-${size.width}.png`, undefined, { animations: 'disabled' });
  }
  await page.setViewportSize(VIEWPORT);
  if (reopenAtDesktop) return;
  await settle(page, name, full);
}

async function expectBackCloses(page: Page, name: string) {
  const url = page.url();
  await page.goBack();
  await expect(page.getByRole('dialog', { name })).toBeHidden();
  expect(page.url()).toBe(url);
}

test.beforeEach(({ browserName }) => {
  test.skip(browserName !== 'chromium', 'CDP safe-area emulation is Chromium only');
});

// #1593: Share Note is a bottom sheet, with Publish to feed beside Done in the footer
test('Share Note is a bottom sheet with Done and Publish to feed in thumb reach', async ({ browser }) => {
  await withMobilePage(browser, async (page) => {
    await notch(page);
    await makeNote(page);
    await openRowMenuItem(page, 'Share…');
    await expectSheet(page, 'Share Note', 'Done', false);
    await expectSheet(page, 'Share Note', 'Publish to feed', false);
    await shoot(page, 'Share Note', 'private', undefined, false);
    // The footer sits below the scrolling body, so nothing stays hidden behind it.
    const sheet = page.getByRole('dialog', { name: 'Share Note' });
    await sheet.getByRole('radio', { name: 'Anyone with the link', exact: true }).check();
    const makePublic = sheet.getByRole('button', { name: 'Make Note Public', exact: true });
    await makePublic.scrollIntoViewIfNeeded();
    const button = (await makePublic.boundingBox())!;
    const done = (await sheet.getByRole('button', { name: 'Done', exact: true }).boundingBox())!;
    expect(button.y + button.height).toBeLessThanOrEqual(done.y);
    await screenshotInBothThemes(page, (theme) => `share-note-scrolled-${theme}-393.png`, undefined, { animations: 'disabled' });
    await expectBackCloses(page, 'Share Note');
  });
});

test('Share Folder is a full sheet with Share folder in thumb reach', async ({ browser }) => {
  await withMobilePage(browser, async (page) => {
    await notch(page);
    await createFolder(page, 'Trips');
    const folder = foldersNav(page).getByRole('button', { name: 'Trips', exact: true });
    const box = (await folder.boundingBox())!;
    await page.mouse.click(box.x + 24, box.y + box.height / 2, { button: 'right' });
    await page.getByRole('menuitem', { name: 'Share folder…' }).click();
    await expectSheet(page, 'Share Folder', 'Share folder');
    await shoot(page, 'Share Folder', 'private');
    // Shared: the sheet has no footer; Copy link and Stop sharing are in the body.
    const sheet = page.getByRole('dialog', { name: 'Share Folder' });
    await sheet.getByRole('button', { name: 'Share folder', exact: true }).tap();
    await expect(sheet.getByRole('textbox', { name: 'Folder link' })).toBeVisible();
    await expect(sheet.getByRole('button', { name: 'Share folder', exact: true })).toHaveCount(0);
    for (const name of ['Copy link', 'Stop sharing (make private)']) {
      const box = (await sheet.getByRole('button', { name }).boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.y + box.height).toBeLessThanOrEqual(VIEWPORT.height - BOTTOM_INSET);
    }
    await shoot(page, 'Share Folder', 'public');
    await expectBackCloses(page, 'Share Folder');
  });
});

test('Version history is a full sheet', async ({ browser }) => {
  await withMobilePage(browser, async (page) => {
    await notch(page);
    // Versions are throttled to one per 5 minutes; a fake clock jumps past that. Leaving a
    // note saves a version, and the sheet lists the earlier ones.
    await page.clock.install();
    const title = `History sheet ${Date.now()}`;
    const back = page.getByRole('button', { name: /^Back to (?!Journal$)/ });
    await foldersNav(page).getByRole('button', { name: 'Main', exact: true }).tap();
    await page.getByRole('button', { name: 'New note', exact: true }).tap();
    await activeTitleInput(page).fill(title);
    await typeInEditor(page, 'first draft');
    await back.tap();
    await openNote(page, title);
    await activeEditor(page).click();
    await page.keyboard.press('ControlOrMeta+a');
    await page.keyboard.type('second');
    await page.clock.fastForward('06:00');
    await back.tap();
    await openNote(page, title);
    await page.getByRole('button', { name: 'More' }).tap();
    await page.getByRole('menuitem', { name: 'Version history' }).tap();
    await expectSheet(page, 'Version history');
    const version = page.getByRole('dialog', { name: 'Version history' }).getByRole('listitem');
    await expect(version).toHaveCount(1);
    expect((await version.boundingBox())!.height).toBeGreaterThanOrEqual(56);
    await shoot(page, 'Version history', 'rows', async () => {
      await page.keyboard.press('Escape');
      await page.getByRole('button', { name: 'Version history' }).first().click();
    });
    await expectBackCloses(page, 'Version history');
  });
});

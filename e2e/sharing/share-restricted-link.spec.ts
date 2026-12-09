import type { Page } from '@playwright/test';
import { test, expect } from '../fixtures';
import { activeTitleInput, createNote, screenshotInBothThemes } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';
import { addToShare, openShareDialog, publicLinkSwitch, shareDialog, shareTab } from '../support/shareDialog';

// #1002: one link for a note, whatever its general access. The share route picks its page
// from the guest read's status: a 403 (the note exists, this viewer can't read it) is
// "You don't have access", a 404 is "Note not found", and a signed-in viewer who has the
// note (their own, or a peer copy under the owner's uniqueId) lands on it in the app.
// Backend-free: guest reads are canned per test; the real statuses are checked against
// odin-core in share-restricted-link.live.spec.ts.

const AUTHOR = 'e2e-author.homebase.test';
const RESTRICTED_ID = '7c2e9a41-5b3d-4f86-a0e1-3d9b6f2c8a57';
const CONNECTION = 'e2e-sam.homebase.test';
const MISSING_ID = '0b8e4c27-5d1a-4f93-a6e2-7c3d9f1b5e40';

/** Answers every *.homebase.test guest read with `status`, as odin-core does for that case. */
async function guestReadsAnswer(page: Page, status: 403 | 404): Promise<void> {
  // A page route takes precedence over the fence's context route.
  await page.route('https://*.homebase.test/api/v2/drives/**', (route) =>
    route.fulfill({
      status,
      contentType: 'application/json',
      body: '{}',
      headers: {
        'access-control-allow-origin': new URL(page.url()).origin,
        'access-control-allow-credentials': 'true',
      },
    }),
  );
}

/** Light and dark shots of a page that reads the theme at load: reloaded in each scheme until `heading` shows. */
async function shootThemes(page: Page, name: string, heading: ReturnType<Page['getByRole']>): Promise<void> {
  for (const theme of ['light', 'dark'] as const) {
    await page.emulateMedia({ colorScheme: theme });
    await page.reload();
    await expect(heading).toBeVisible({ timeout: 30_000 });
    await page.screenshot({ path: test.info().outputPath(`${name}-${theme}.png`) });
  }
  await page.emulateMedia({ colorScheme: null });
}

const noAccess = (page: Page) => page.getByRole('heading', { level: 1, name: "You don't have access to this note" });

test('a signed-out visitor sees no access with Sign in, or not found for a missing note', async ({ anonPage }) => {
  await guestReadsAnswer(anonPage, 403);
  await anonPage.goto(`/share/${AUTHOR}/${RESTRICTED_ID}`);
  await assertTestOrigin(anonPage);
  await expect(noAccess(anonPage)).toBeVisible({ timeout: 15_000 });
  const signIn = anonPage.getByRole('link', { name: 'Sign in' });
  await expect(signIn).toBeVisible();
  await shootThemes(anonPage, 'share-no-access-signed-out', noAccess(anonPage));

  // Signing in returns to the in-app route that opens the note for a recipient.
  await signIn.click();
  await expect(anonPage).toHaveURL(/\/welcome\?returnUrl=/);
  const returnUrl = new URL(anonPage.url()).searchParams.get('returnUrl');
  expect(returnUrl).toBe(`/open-shared?identity=${AUTHOR}&file=${RESTRICTED_ID}`);

  await anonPage.unrouteAll();
  await guestReadsAnswer(anonPage, 404);
  await anonPage.goto(`/share/${AUTHOR}/${MISSING_ID}`);
  await expect(anonPage.getByRole('heading', { level: 1, name: 'Note not found' })).toBeVisible({ timeout: 15_000 });
  await expect(anonPage.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
  await shootThemes(anonPage, 'share-not-found', anonPage.getByRole('heading', { level: 1, name: 'Note not found' }));
});

test('a signed-in viewer without the note sees no access, with no Sign in', async ({ app }) => {
  // A normal viewer after #1494 holds peer read (305), so the pull runs and finds nothing
  await app.route('**/auth/context**', (route) =>
    route.fulfill({
      json: {
        caller: { odinId: 'e2e-owner.homebase.test', securityLevel: 'owner' },
        permissionContext: {
          permissionGroups: [{
            driveGrants: [{
              permissionedDrive: { drive: { alias: 'd5f411fa83fd4854a3bd7e974cc9bca9', type: '30743710039d4b97bbd352f343d1c9df' }, permission: 'readWrite' },
            }],
            permissionSet: { keys: [10, 305, 405] },
          }],
        },
      },
    }),
  );
  await guestReadsAnswer(app, 403);
  await app.goto(`/share/${AUTHOR}/${RESTRICTED_ID}`);
  await assertTestOrigin(app);
  // The pull from the author finds nothing (there is no backend), so: no access.
  await expect(noAccess(app)).toBeVisible({ timeout: 30_000 });
  await expect(app).toHaveURL(/\/open-shared\?/);
  await expect(app.getByRole('link', { name: 'Sign in' })).toHaveCount(0);
  await shootThemes(app, 'share-no-access-signed-in', noAccess(app));
});

// #1494: without peer read the viewer's own server refuses the pull, so the link offers the grant
test('a signed-in viewer without peer read is offered the permission grant, which returns to the link', async ({ app }) => {
  await app.route('**/auth/context**', (route) =>
    route.fulfill({
      json: {
        caller: { odinId: 'e2e-owner.homebase.test', securityLevel: 'owner' },
        permissionContext: {
          permissionGroups: [{
            driveGrants: [{
              permissionedDrive: { drive: { alias: 'd5f411fa83fd4854a3bd7e974cc9bca9', type: '30743710039d4b97bbd352f343d1c9df' }, permission: 'readWrite' },
            }],
            // ReadConnections and SendPushNotifications, the base consent before #1494
            permissionSet: { keys: [10, 405] },
          }],
        },
      },
    }),
  );
  await guestReadsAnswer(app, 403);
  await app.goto(`/share/${AUTHOR}/${RESTRICTED_ID}`);
  await assertTestOrigin(app);

  const grant = app.getByRole('dialog', { name: /^Journal needs/ });
  await expect(grant).toBeVisible({ timeout: 30_000 });
  await expect(grant.getByRole('listitem')).toContainText(['Receive notes from people']);
  await expect(noAccess(app)).toHaveCount(0);
  const href = new URL((await grant.getByRole('link', { name: /^Grant/ }).getAttribute('href'))!);
  expect(href.searchParams.get('p')?.split(',')).toContain('305');
  const back = new URL(href.searchParams.get('return')!);
  expect(`${back.pathname}${back.search}`).toBe(`/open-shared?identity=${AUTHOR}&file=${RESTRICTED_ID}`);
  await shootThemes(app, 'share-needs-peer-read', grant);
});

test('the Share dialog copies a restricted note\'s link, and a viewer who has the note lands on it', async ({ app }) => {
  test.setTimeout(90_000);
  await assertTestOrigin(app);
  await app.context().grantPermissions(['clipboard-read', 'clipboard-write']);
  const title = `Restricted link ${Date.now()}`;
  // The owner's connection list is a stub: there is no backend to ask.
  await app.route('**/api/v2/connections/connected**', (route) =>
    route.fulfill({ json: { cursor: null, results: [{ odinId: CONNECTION }] } }));
  await createNote(app, { title, body: 'Only for the people it is shared with.' });
  const notePath = new URL(app.url()).pathname;
  const docId = notePath.split('/').pop()!;

  await openShareDialog(app, title);
  const dialog = shareDialog(app);
  const copyLink = dialog.getByRole('button', { name: 'Copy link' });
  const help = dialog.getByText('Only people with access can open this link.');
  const shots = async (state: string) => {
    for (const [viewport, size] of [['1280', { width: 1280, height: 800 }], ['393', { width: 393, height: 852 }]] as const) {
      await app.setViewportSize(size);
      await expect(dialog).toBeVisible();
      await screenshotInBothThemes(app, (theme) => `share-dialog-${state}-${theme}-${viewport}.png`);
    }
    await app.setViewportSize({ width: 1280, height: 800 });
  };

  // Only the owner has access: a link no one else can open is no use, so there is none to copy.
  await shareTab(dialog, 'Public link').click();
  await expect(publicLinkSwitch(dialog)).not.toBeChecked();
  await expect(copyLink).toHaveCount(0);
  await expect(help).toHaveCount(0);
  await shots('restricted-owner-only');

  // Shared with one person (a stubbed connection): the link and its help appear.
  await shareTab(dialog, 'People').click();
  await addToShare(app, CONNECTION);
  await expect(shareTab(dialog, 'People')).toHaveAccessibleName('People (2)');
  await shareTab(dialog, 'Public link').click();
  await expect(help).toBeVisible();
  await shots('restricted-shared-with-one-person');
  await copyLink.click();
  await expect(dialog.getByRole('button', { name: 'Copied' })).toBeVisible();
  const link = new URL(await app.evaluate(() => navigator.clipboard.readText()));
  expect(link.origin).toBe(new URL(app.url()).origin);
  expect(link.pathname).toMatch(new RegExp(`^/share/[^/]+/${docId}$`));
  // The dialog has an unsaved change: the button says Save, and Escape asks before discarding.
  await expect(dialog.getByRole('button', { name: 'Save', exact: true })).toBeVisible();
  await app.keyboard.press('Escape');
  const discard = app.getByRole('dialog', { name: 'Discard changes?' });
  await expect(discard).toBeVisible();
  await discard.getByRole('button', { name: 'Discard' }).click();
  await expect(dialog).toBeHidden();

  // The note is not public (403), and this Journal has it: the link opens it here.
  await guestReadsAnswer(app, 403);
  await app.goto(link.pathname);
  await expect(app).toHaveURL(new RegExp(`${notePath}$`), { timeout: 30_000 });
  await expect(activeTitleInput(app)).toHaveValue(title);
});

import { test, expect, waitForAppReady } from '../fixtures';
import { createNote, inBothThemes, typeInEditor, waitForNoteSaved } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';
import { shareDialog } from '../support/shareDialog';

// #1540: with private notes on, a note is created and edited on the zero-knowledge drive, making it
// public copies it to the journal drive (and an edit updates that copy), and making it private
// deletes the copy. Hermetic: the drive's answers are canned per request, and the requests are
// checked by drive. Without the drive's keys in the token the SDK falls back to the shared secret,
// so this covers which drive each write goes to; the encryption is covered in odin-js.

const IDENTITY = 'e2e-owner.homebase.test';
const PRIVATE = '05ccb3a80d2741f5af7b3a333379f703';
const JOURNAL = 'd5f411fa83fd4854a3bd7e974cc9bca9';
const FILE_ID = { [PRIVATE]: 'zk-note', [JOURNAL]: 'public-copy' } as const;

interface Write { method: string; alias: string; path: string }

test('a private note lives on the private drive, and only its public copy on the journal drive', async ({ app }) => {
  await assertTestOrigin(app);
  await app.setViewportSize({ width: 1280, height: 720 });
  await app.evaluate((identity) => {
    localStorage.setItem('e2e-zk-private-notes', '1');
    localStorage.setItem(`journal-zk-opt-in:${identity}`, '1');
  }, IDENTITY);
  await app.reload();
  await assertTestOrigin(app);
  await waitForAppReady(app);

  const writes: Write[] = [];
  const versions: Record<string, string> = {};
  let uniqueId = '';
  let copyExists = false;
  const header = (alias: keyof typeof FILE_ID) => ({
    fileId: FILE_ID[alias],
    fileState: 'active',
    fileSystemType: 'Standard',
    fileMetadata: {
      isEncrypted: false,
      versionTag: versions[alias] ?? 'v0',
      created: 1,
      updated: 1,
      payloads: [{ key: 'jrnl_txt', contentType: 'application/octet-stream', lastModified: 1, thumbnails: [] }],
      appData: { uniqueId, fileType: 605, dataType: 0, groupId: 'main', content: JSON.stringify({ title: 'Diary' }) },
    },
    serverMetadata: { accessControlList: { requiredSecurityGroup: alias === JOURNAL ? 'Anonymous' : 'Owner' } },
    // No key header: an edit's push would hand the SDK this one to decrypt, and a fake can't be decrypted
  });

  await app.route(`https://${IDENTITY}/api/v2/drives/**`, (route) => {
    const request = route.request();
    const match = new URL(request.url()).pathname.match(/^\/api\/v2\/drives\/([0-9a-f]+)\/files(\/.*)?$/);
    const alias = match?.[1];
    if (alias !== PRIVATE && alias !== JOURNAL) return route.fallback();
    const path = match![2] ?? '';
    const method = request.method();
    const fileId = FILE_ID[alias];
    const written = (json: object) => {
      writes.push({ method, alias, path });
      versions[alias] = `${fileId}-v${writes.length}`;
      // The v2 drive API answers with a top-level fileId; the SDK builds `file` from it
      return route.fulfill({ json: { newVersionTag: versions[alias], fileId, globalTransitId: null, recipientStatus: {}, ...json } });
    };

    if (method === 'POST' && path === '') {
      if (alias === JOURNAL) copyExists = true;
      return written({});
    }
    if (method === 'PATCH' && path === `/${fileId}`) return written({});
    if (method === 'POST' && path === `/${fileId}/delete`) {
      writes.push({ method, alias, path });
      copyExists = false;
      return route.fulfill({ json: {} });
    }
    if (method === 'GET' && path.startsWith('/by-uid/')) {
      uniqueId = path.split('/')[2];
      const exists = alias === JOURNAL ? copyExists : !!versions[PRIVATE];
      return exists ? route.fulfill({ json: header(alias) }) : route.fulfill({ status: 404, json: {} });
    }
    if (method === 'GET' && path === `/${fileId}/header`) return route.fulfill({ json: header(alias) });
    // No content to copy: the copy's own content is what the app pushes
    if (method === 'GET' && path.startsWith(`/${fileId}/payload/`)) return route.fulfill({ status: 404, json: {} });
    return route.fallback();
  });
  const drivesWritten = (from = 0) => writes.slice(from).map((w) => `${w.method} ${w.alias === PRIVATE ? 'private' : 'journal'}${w.path}`);

  // Create: the note's first push goes to the private drive
  const title = `Private diary ${Date.now()}`;
  await createNote(app, { title, body: 'Only for me.' });
  await waitForNoteSaved(app);
  uniqueId = new URL(app.url()).pathname.split('/').filter(Boolean).pop()!;
  await app.evaluate((docId) => window.__journalE2E!.pushNote(docId), uniqueId);
  expect(drivesWritten()).toEqual(['POST private']);

  // Make public: the note is only flagged, and copied to the journal drive
  await app.getByTestId('note-row').filter({ hasText: title }).click({ button: 'right' });
  await app.getByRole('menuitem', { name: 'Share' }).click();
  const dialog = shareDialog(app);
  await dialog.getByRole('radio', { name: 'Anyone with the link', exact: true }).check();
  // #1593: the row says public means a readable copy of a private note
  await expect(dialog.getByText('This is a private note, encrypted on your Homebase.', { exact: false })).toBeVisible();
  await dialog.getByRole('button', { name: 'Make Note Public' }).click();
  await expect(dialog.getByRole('textbox', { name: 'Public link' })).toBeVisible({ timeout: 30_000 });
  const published = drivesWritten(1);
  expect(published[0]).toBe('PATCH private/zk-note');
  expect(published).toContain('POST journal');
  expect(published.at(-1)).toBe('PATCH journal/public-copy');
  await inBothThemes(app, (theme) => app.screenshot({ path: test.info().outputPath(`zk-note-public-${theme}-1280.png`) }));

  // Edit: the note is patched on the private drive, then its copy
  await app.keyboard.press('Escape');
  await expect(dialog).toBeHidden();
  const beforeEdit = writes.length;
  await typeInEditor(app, ' Now shared.');
  await waitForNoteSaved(app);
  await app.evaluate((docId) => window.__journalE2E!.pushNote(docId), uniqueId);
  expect(drivesWritten(beforeEdit)).toEqual(['PATCH private/zk-note', 'PATCH journal/public-copy']);

  // Make private: the note is flagged again, and the copy deleted
  const beforePrivate = writes.length;
  await app.getByTestId('note-row').filter({ hasText: title }).click({ button: 'right' });
  await app.getByRole('menuitem', { name: 'Share' }).click();
  await dialog.getByRole('radio', { name: 'Only you', exact: true }).check();
  await dialog.getByRole('button', { name: 'Stop sharing', exact: true }).click();
  await expect(dialog.getByText('Only you can open')).toBeVisible({ timeout: 30_000 });
  expect(drivesWritten(beforePrivate)).toEqual(['PATCH private/zk-note', 'POST journal/public-copy/delete']);
  expect(writes.filter((w) => w.alias === JOURNAL && w.method === 'POST' && w.path === '')).toHaveLength(1);
});

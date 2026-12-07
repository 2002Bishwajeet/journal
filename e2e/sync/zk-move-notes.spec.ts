import { test, expect, waitForAppReady } from '../fixtures';
import { activeEditor, createNote, inBothThemes, openNote, openSettingsSection, settingsPanel, typeInEditor, waitForNoteSaved } from '../support/actions';
import { assertTestOrigin } from '../support/origin-guard';

// #1541: notes written before the opt-in move from the journal drive to the private drive. Each is
// copied, read back, and only then deleted from the journal drive; it stays readable here, and its
// next edit goes to the private drive. A shared note isn't moved while someone it's shared with
// has no private notes (#1542). Hermetic: the drives' answers
// are canned per request. A file is answered unencrypted with the Yjs content the note holds, which
// is what the private drive gives back once the SDK has decrypted the copy; the encryption itself
// is covered in odin-js.

const IDENTITY = 'e2e-owner.homebase.test';
const PRIVATE = '05ccb3a80d2741f5af7b3a333379f703';
const JOURNAL = 'd5f411fa83fd4854a3bd7e974cc9bca9';
const MAIN_FOLDER_ID = '06cf9262-4eae-4276-b0d1-8ca3cf5be6f4';

interface Note { docId: string; title: string; state?: Buffer; old: boolean; copy?: 'empty' | 'filled'; content?: object }

test('opting in moves each private note to the private drive, read back before its old file goes', async ({ app }) => {
  await assertTestOrigin(app);
  await app.setViewportSize({ width: 1280, height: 800 });

  // By uniqueId without dashes, as the file ids carry it
  const notes = new Map<string, Note>();
  const key = (uniqueId: string) => uniqueId.replace(/-/g, '').toLowerCase();
  const events: string[] = [];
  let pushing = '';
  // The note last looked up on the private drive: the next file made there is its copy
  let lookedUp = '';

  const header = (note: Note, drive: 'old' | 'zk') => ({
    fileId: `${drive}-${key(note.docId)}`,
    fileState: 'active',
    fileSystemType: 'Standard',
    fileMetadata: {
      isEncrypted: false,
      versionTag: drive === 'old' ? 'old-v1' : note.copy === 'filled' ? 'zk-v2' : 'zk-v1',
      created: 1,
      updated: drive === 'old' ? 1 : 2,
      payloads: drive === 'old' || note.copy === 'filled'
        ? [{ key: 'jrnl_txt', contentType: 'application/octet-stream', lastModified: 1, thumbnails: [] }]
        : [],
      appData: { uniqueId: note.docId, fileType: 605, dataType: 706, groupId: MAIN_FOLDER_ID, content: JSON.stringify(note.content ?? { title: note.title }) },
    },
    serverMetadata: { accessControlList: { requiredSecurityGroup: 'Owner' } },
  });

  // Nobody the shared note is shared with has a private notes drive
  await app.route(`https://${IDENTITY}/api/v2/peer/**/public-key`, (route) => route.fulfill({ status: 404, json: {} }));
  await app.route(`https://${IDENTITY}/api/v2/drives/**`, (route) => {
    const request = route.request();
    const match = new URL(request.url()).pathname.match(/^\/api\/v2\/drives\/([0-9a-f]+)\/files(\/.*)?$/);
    const alias = match?.[1];
    if (alias !== PRIVATE && alias !== JOURNAL) return route.fallback();
    const drive = alias === PRIVATE ? 'private' : 'journal';
    const path = match![2] ?? '';
    const method = request.method();
    const written = (fileId: string, versionTag: string) =>
      route.fulfill({ json: { newVersionTag: versionTag, fileId, globalTransitId: null, recipientStatus: {} } });

    if (method === 'GET' && path.startsWith('/by-uid/')) {
      const note = notes.get(key(path.split('/')[2]));
      if (drive === 'private' && note) lookedUp = key(note.docId);
      const exists = drive === 'journal' ? note?.old : !!note?.copy;
      return note && exists ? route.fulfill({ json: header(note, drive === 'journal' ? 'old' : 'zk') }) : route.fulfill({ status: 404, json: {} });
    }
    if (method === 'POST' && path === '') {
      // The journal drive's: a note's first push before the opt-in. The private drive's: a copy.
      const id = drive === 'journal' ? pushing : lookedUp;
      const note = notes.get(id)!;
      if (drive === 'journal') note.old = true;
      else note.copy = 'empty';
      events.push(`POST ${drive} ${note.title}`);
      return written(`${drive === 'journal' ? 'old' : 'zk'}-${id}`, drive === 'journal' ? 'old-v1' : 'zk-v1');
    }

    const file = path.match(/^\/(old|zk)-([0-9a-f]{32})(\/.*)?$/);
    const note = file && notes.get(file[2]);
    if (!note) return route.fallback();
    const sub = file![3] ?? '';
    if (method === 'GET' && sub === '/header') return route.fulfill({ json: header(note, file![1] as 'old' | 'zk') });
    if (method === 'GET' && sub.startsWith('/payload/jrnl_txt')) {
      const there = file![1] === 'old' ? note.old : note.copy === 'filled';
      if (file![1] === 'zk') events.push(`READ private ${note.title}`);
      return there && note.state
        ? route.fulfill({ body: note.state, contentType: 'application/octet-stream' })
        : route.fulfill({ status: 404, json: {} });
    }
    if (method === 'PATCH' && sub === '') {
      note.copy = 'filled';
      events.push(`PATCH ${drive} ${note.title}`);
      return written(`zk-${key(note.docId)}`, 'zk-v2');
    }
    if (method === 'POST' && sub === '/delete') {
      note.old = false;
      events.push(`DELETE ${drive} ${note.title}`);
      return route.fulfill({ json: {} });
    }
    return route.fallback();
  });

  // Before the opt-in: two private notes on the journal drive, and one shared with people
  const bodies = { 'Before private notes': 'Written on the journal drive.', 'Second old note': 'Also from before.' };
  for (const [title, body] of Object.entries(bodies)) {
    await createNote(app, { title, body });
    await waitForNoteSaved(app);
    const docId = new URL(app.url()).pathname.split('/').filter(Boolean).pop()!;
    notes.set(key(docId), { docId, title, old: false });
    pushing = key(docId);
    await app.evaluate((id) => window.__journalE2E!.pushNote(id), docId);
    const state = await app.evaluate((id) => window.__journalE2E!.noteState(id), docId);
    notes.get(key(docId))!.state = Buffer.from(state);
  }
  await app.evaluate(() => window.__journalE2E!.seedCollaborativeNote('Team plan'));
  const teamPlan = '00000000-0000-4000-8000-000000000828';
  notes.set(key(teamPlan), {
    docId: teamPlan, title: 'Team plan', old: true,
    content: { title: 'Team plan', isCollaborative: true, odinIds: ['sam.homebase.test', 'alex.homebase.test'] },
  });
  // On disk before the reload below: a commit returns before PGlite flushes it to IndexedDB
  await app.evaluate(() => window.__journalE2E!.syncToDisk());
  expect(events).toEqual(['POST journal Before private notes', 'POST journal Second old note']);

  // Opt in: from here on the app's own sync may start the move too
  const beforeMove = events.length;
  await app.evaluate((identity) => {
    localStorage.setItem('e2e-zk-private-notes', '1');
    localStorage.setItem(`journal-zk-opt-in:${identity}`, '1');
  }, IDENTITY);
  await app.reload();
  await assertTestOrigin(app);
  await waitForAppReady(app);

  // The move; a sync that worked may have started it already, and this joins it
  const progress = await app.evaluate(() => window.__journalE2E!.moveNotesToZk());
  expect(progress).toMatchObject({ moved: 2, total: 2, failed: [], notMoved: [{ title: 'Team plan' }] });
  const moved = events.slice(beforeMove);
  for (const title of Object.keys(bodies)) {
    const own = moved.filter((e) => e.endsWith(` ${title}`));
    // Made, filled, read back, made a note once it matches, and only then the old file goes
    expect(own).toEqual([`POST private ${title}`, `PATCH private ${title}`, `READ private ${title}`, `PATCH private ${title}`, `DELETE journal ${title}`, `READ private ${title}`]);
  }
  expect(moved.filter((e) => e.endsWith(' Team plan'))).toEqual([]);

  // Every note reads as before, and its next edit goes to the private drive
  for (const [title, body] of Object.entries(bodies)) {
    await openNote(app, title);
    await expect(activeEditor(app)).toContainText(body);
  }
  const [firstTitle] = Object.keys(bodies);
  await openNote(app, firstTitle);
  const beforeEdit = events.length;
  await typeInEditor(app, ' Edited after the move.');
  await waitForNoteSaved(app);
  const firstId = [...notes.values()].find((n) => n.title === firstTitle)!.docId;
  await app.evaluate((id) => window.__journalE2E!.pushNote(id), firstId);
  const edits = events.slice(beforeEdit);
  expect(edits.length).toBeGreaterThan(0);
  expect(new Set(edits)).toEqual(new Set([`PATCH private ${firstTitle}`]));

  // Settings -> Account: nothing left to move, and the shared note waits
  await app.getByRole('button', { name: 'Settings' }).click();
  const dialog = app.getByRole('dialog', { name: 'Settings' });
  await openSettingsSection(dialog, 'Account');
  const panel = settingsPanel(dialog);
  await expect(panel.getByText('1 note not moved yet')).toBeVisible();
  await expect(panel.getByText(/Team plan\. Shared notes move once everyone/)).toBeVisible();
  await expect(panel.getByText(/Moving notes/)).toHaveCount(0);
  await expect(panel.getByText(/couldn't move/)).toHaveCount(0);
  await inBothThemes(app, (theme) => app.screenshot({ path: test.info().outputPath(`zk-move-settings-${theme}-1280.png`) }));
});

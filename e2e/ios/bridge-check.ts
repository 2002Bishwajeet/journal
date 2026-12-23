// The App Group bridge in the iOS Simulator (#1097): edits a note, queues actions by hand, hides the
// notes and signs out, and checks the files widgets and intents would read, and the widgets
// widgets-check.ts added (#1105). Runs after share-check.ts, which leaves a note to edit. CI only (the
// ios-share job in .github/workflows/ios-safari.yml).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import type { BridgeAction, BridgeSnapshot } from '../../src/lib/native/bridge.ts';
import { APP, APP_GROUP, OUT, UDID, browser, failures, find, home, lockScreen, screenshot, simctl, step, tap, widgetsShow } from './app.ts';

const BRIDGE = `${APP_GROUP}/Bridge`;
const ACTIONS = `${BRIDGE}/Actions`;

const snapshotText = () => readFileSync(`${BRIDGE}/snapshot.json`, 'utf8');
const snapshot = () => JSON.parse(snapshotText()) as BridgeSnapshot;
/** How many of the snapshot's notes have `text` in the title. */
const titled = (text: string) => {
  const shown = snapshot();
  return shown.redacted ? 0 : shown.recent.filter((note) => note.title.includes(text)).length;
};
const queued = () => (existsSync(ACTIONS) ? readdirSync(ACTIONS).length : 0);
/** An action as a widget would queue it, in a file of any name. */
function queue(id: string, text: string) {
  const action: BridgeAction = { id, type: 'new_note', text, createdAt: new Date().toISOString(), source: 'widget' };
  mkdirSync(ACTIONS, { recursive: true });
  writeFileSync(`${ACTIONS}/by-hand-${id}.json`, JSON.stringify(action));
}

const waitFor = (what: string, check: () => boolean, timeout: number) =>
  browser.waitUntil(async () => check(), { timeout, interval: 100, timeoutMsg: `timed out waiting for ${what}` });
const returnToApp = () => browser.execute('mobile: backgroundApp', { seconds: 3 });

await step('edit', async () => {
  await browser.execute('mobile: launchApp', { bundleId: APP });
  await waitFor('a note in snapshot.json', () => existsSync(`${BRIDGE}/snapshot.json`) && snapshot().recent.length > 0, 120_000);
  const { recent, today } = snapshot();
  // Not today's note, which widgets-check.ts made: its title is its date.
  await browser.execute('mobile: deepLink', { url: `journal://note/${recent.find((note) => note.id !== today.id)!.id}`, bundleId: APP });
  await (await find(`label == 'Note title'`)).addValue('zebra');
  const typed = Date.now();
  await waitFor('the edit in snapshot.json', () => titled('zebra') === 1, 10_000);
  console.log(`snapshot.json had the edit ${Date.now() - typed} ms after it was typed`);
  writeFileSync(`${OUT}/snapshot-visible.json`, snapshotText());
  await screenshot('bridge-edit');
});

await step('leave', async () => {
  await (await find(`label == 'Note title'`)).addValue('yak');
  await browser.execute('mobile: pressButton', { name: 'home' });
  const left = Date.now();
  const written = () => titled('yak') === 1;
  try {
    await waitFor('the last edit in snapshot.json', written, 5000);
    console.log(`snapshot.json had the last edit ${Date.now() - left} ms after the app was left`);
  } catch (error) {
    // Late or never, and what had the CPU: an app in the background gets only what the rest of the Mac leaves it.
    writeFileSync(`${OUT}/leave-top.txt`, execFileSync('top', ['-l', '2', '-o', 'cpu', '-n', '25', '-stats', 'pid,command,cpu,time,state']));
    await waitFor('', written, 20_000).then(
      () => console.log(`::warning::leave: the last edit came ${Date.now() - left} ms after the app was left`),
      () => console.log('::warning::leave: the last edit did not come while the app was in the background'),
    );
    throw error;
  } finally {
    // The next steps need the app open, also when this one fails.
    await browser.execute('mobile: activateApp', { bundleId: APP });
  }
});

await step('action', async () => {
  queue('hand-1', 'From a widget\nmilk');
  await returnToApp();
  await waitFor('the app to take the action', () => queued() === 0, 15_000);
  await waitFor('the note in snapshot.json', () => titled('From a widget') === 1, 15_000);
  // The same action again, as after a crash before the delete.
  queue('hand-1', 'From a widget\nmilk');
  await returnToApp();
  await waitFor('the app to take the action again', () => queued() === 0, 15_000);
  await browser.pause(5000);
  if (titled('From a widget') !== 1) throw new Error(`the action made ${titled('From a widget')} notes`);
});

await step('signal', async () => {
  queue('hand-2', 'From an intent');
  simctl('spawn', UDID, 'notifyutil', '-p', 'group.id.biswa.journal.bridge-action');
  await waitFor('the open app to take the action', () => queued() === 0, 5000);
  await waitFor('the note in snapshot.json', () => titled('From an intent') === 1, 15_000);
});

await step('hidden', async () => {
  // The note opened from a link, so Back goes through the notes open before it. The tab bar shows past the last.
  const settings = `type == 'XCUIElementTypeButton' AND label == 'Settings'`;
  while (!(await find(settings, 2000).catch(() => null))) await tap(`type == 'XCUIElementTypeButton' AND label BEGINSWITH 'Back to'`);
  await tap(settings);
  await tap(`label CONTAINS 'Security'`);
  const toggle = `type == 'XCUIElementTypeSwitch' AND label == 'Show notes outside the app'`;
  await find(toggle);
  const before = snapshot();
  // Polled during the tap: the purge itself redacts the file, before the page's next write.
  const [purged] = await Promise.all([
    waitFor('the redacted snapshot', () => snapshot().redacted, 15_000).then(snapshot),
    tap(toggle),
  ]);
  if (purged.updatedAt !== before.updatedAt) throw new Error('only the next write redacted the snapshot');
  await browser.pause(4000);
  if (!snapshot().redacted || /title|snippet|zebra/.test(snapshotText())) throw new Error(`titles in the snapshot: ${snapshotText()}`);
  writeFileSync(`${OUT}/snapshot-redacted.json`, snapshotText());
  await screenshot('bridge-hidden');
  // Today in two sizes and Recent notes.
  await home();
  await widgetsShow('Open Journal', 3);
  await screenshot('widgets-hidden');
  const shown = await browser.getPageSource();
  const titles = before.redacted ? [] : before.recent.map((note) => note.title).filter((title) => title && shown.includes(title));
  if (titles.length) throw new Error(`titles in the widgets: ${titles.join(', ')}`);
  await lockScreen();
  await screenshot('widgets-hidden-lock');
  await browser.execute('mobile: unlock');
  await browser.execute('mobile: activateApp', { bundleId: APP });
});

await step('sign-out', async () => {
  queue('hand-3', 'Never imported');
  await tap(`type == 'XCUIElementTypeButton' AND label == 'Settings'`);
  await tap(`type == 'XCUIElementTypeButton' AND label CONTAINS 'Account'`);
  await tap(`type == 'XCUIElementTypeButton' AND label == 'Sign out'`);
  await find(`type == 'XCUIElementTypeStaticText' AND label == 'Sign out?'`);
  await tap(`type == 'XCUIElementTypeButton' AND label == 'Sign out'`);
  await waitFor('the files to go', () => !existsSync(BRIDGE), 10_000);
  const wiped = Date.now();
  await browser.waitUntil(() => find(`type == 'XCUIElementTypeButton' AND label == 'Sign out'`, 1000).then(() => false, () => true), {
    timeout: 90_000,
    timeoutMsg: 'the app is still signed in',
  });
  console.log(`the sign-out ended ${Date.now() - wiped} ms after the files went`);
  await browser.pause(8000);
  if (existsSync(BRIDGE)) throw new Error('the files came back after the sign-out');
  await screenshot('bridge-signed-out');
  await home();
  await widgetsShow('Sign in to Journal', 3);
  await screenshot('widgets-signed-out');
});

if (failures.length) {
  const log = simctl('spawn', UDID, 'log', 'show', '--info', '--last', '10m', '--predicate', 'processImagePath CONTAINS "Journal" OR eventMessage CONTAINS "com.biswa.journal"');
  writeFileSync(`${OUT}/bridge.log`, log);
}
await browser.deleteSession().catch(() => {});
if (failures.length) process.exit(1);

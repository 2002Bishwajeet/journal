import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { APP, APP_GROUP, OUT, UDID, browser, failures, find, screenshot, simctl, step, tap } from './app.ts';

const BRIDGE = `${APP_GROUP}/Bridge`;
const ACTIONS = `${BRIDGE}/Actions`;
const actions = () => (existsSync(ACTIONS) ? readdirSync(ACTIONS).map((f) => readFileSync(`${ACTIONS}/${f}`, 'utf8')) : []);
const SHORTCUTS = 'com.apple.shortcuts';
let n = 0;
const running = () => { try { return simctl('spawn', UDID, 'launchctl', 'list').split('\n').filter((l) => /biswa/.test(l)).join(' | '); } catch { return '?'; } };
const dump = async (name: string) => {
  const id = `probe-${String(++n).padStart(2, '0')}-${name}`;
  await screenshot(id).catch(() => {});
  writeFileSync(`${OUT}/${id}.xml`, await browser.getPageSource().catch(String));
  console.log(`${id}: actions ${JSON.stringify(actions())} running ${running()}`);
};
const type = async (text: string) => browser.execute('mobile: keys', { keys: [...text] }).catch((e: Error) => console.log(`keys: ${e.message}`));
const open = async () => {
  await browser.execute('mobile: terminateApp', { bundleId: SHORTCUTS });
  await browser.execute('mobile: launchApp', { bundleId: SHORTCUTS });
  await browser.pause(4000);
};

await step('snapshot', async () => {
  await browser.execute('mobile: launchApp', { bundleId: APP });
  await browser.waitUntil(async () => existsSync(`${BRIDGE}/snapshot.json`), { timeout: 120_000, interval: 500 });
  await browser.pause(3000);
  await browser.execute('mobile: terminateApp', { bundleId: APP });
});
await step('run', async () => {
  await open();
  await tap(`name == 'square.and.pencil'`, 10_000);
  await browser.pause(6000);
  await dump('new-note');
  const field = await browser.$(`-ios predicate string:type IN {'XCUIElementTypeTextView', 'XCUIElementTypeTextField'}`);
  await field.addValue('From Shortcuts');
  await dump('typed');
  await tap(`label IN {'Done', 'OK', 'Submit'}`, 5000);
  await browser.pause(3000);
  await dump('done');
});
await step('siri', async () => {
  await browser.execute('mobile: pressButton', { name: 'home' });
  await browser.pause(2000);
  for (const text of ['New note in Journal', 'Add to today in Journal Dev']) {
    await browser.execute('mobile: siriCommand', { text });
    for (const at of [3, 8, 15]) {
      await browser.pause(at === 3 ? 3000 : 6000);
      await dump(`siri-${text.replaceAll(' ', '-')}-${at}`);
    }
    await browser.execute('mobile: pressButton', { name: 'home' });
    await browser.pause(3000);
  }
});
await step('editor', async () => {
  await open();
  await tap(`label == 'Create Shortcut'`, 10_000);
  await browser.pause(3000);
  await tap(`type IN {'XCUIElementTypeSearchField', 'XCUIElementTypeTextField'}`, 5000);
  await (await browser.$(`-ios predicate string:type == 'XCUIElementTypeSearchField'`)).addValue('Journal');
  await browser.pause(3000);
  await dump('editor-search');
  await tap(`type == 'XCUIElementTypeCell' AND label CONTAINS 'New note'`, 5000);
  await browser.pause(3000);
  await dump('editor-action');
  await tap(`label == 'Text'`, 5000);
  await browser.pause(2000);
  await dump('editor-text');
  await type('With text');
  await browser.pause(1000);
  await dump('editor-typed');
  await tap(`label IN {'Play', 'Run', 'Run Shortcut'}`, 5000);
  await browser.pause(5000);
  await dump('editor-ran');
});
await step('search', async () => {
  await open();
  await tap(`label == 'Create Shortcut'`, 10_000);
  await browser.pause(3000);
  await (await browser.$(`-ios predicate string:type == 'XCUIElementTypeSearchField'`)).addValue('Search notes');
  await browser.pause(3000);
  await dump('search-search');
  await tap(`type == 'XCUIElementTypeCell' AND label CONTAINS 'Search notes'`, 5000);
  await browser.pause(3000);
  await dump('search-action');
  await tap(`label IN {'Play', 'Run', 'Run Shortcut'}`, 5000);
  await browser.pause(5000);
  await dump('search-ask');
});
writeFileSync(`${OUT}/probe.log`, simctl('spawn', UDID, 'log', 'show', '--info', '--last', '6m', '--predicate', 'process == "IntentsExtension" OR ((process == "linkd" OR process == "siriactionsd" OR process == "assistantd" OR process == "BackgroundShortcutRunner") AND (eventMessage CONTAINS "biswa" OR eventMessage CONTAINS "NewNote" OR eventMessage CONTAINS "AddToToday"))'));
await browser.deleteSession().catch(() => {});
if (failures.length) process.exit(1);

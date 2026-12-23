import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { APP, APP_GROUP, OUT, UDID, browser, failures, find, screenshot, simctl, step, tap } from './app.ts';

const BRIDGE = `${APP_GROUP}/Bridge`;
const ACTIONS = `${BRIDGE}/Actions`;
const actions = () => (existsSync(ACTIONS) ? readdirSync(ACTIONS).map((f) => readFileSync(`${ACTIONS}/${f}`, 'utf8')) : []);
const SHORTCUTS = 'com.apple.shortcuts';
let n = 0;
const state = () => browser.execute('mobile: queryAppState', { bundleId: APP });
const dump = async (name: string) => {
  const id = `probe-${String(++n).padStart(2, '0')}-${name.replaceAll(' ', '-')}`;
  await screenshot(id).catch(() => {});
  writeFileSync(`${OUT}/${id}.xml`, await browser.getPageSource().catch(String));
  console.log(`${id}: actions ${JSON.stringify(actions())} app ${await state()} ${new Date().toISOString()}`);
};
const button = (label: string) => `type == 'XCUIElementTypeButton' AND label == '${label}'`;
const field = `type IN {'XCUIElementTypeTextView', 'XCUIElementTypeTextField', 'XCUIElementTypeSearchField'}`;
const open = async () => {
  await browser.execute('mobile: terminateApp', { bundleId: SHORTCUTS });
  await browser.execute('mobile: launchApp', { bundleId: SHORTCUTS });
  await browser.pause(4000);
};
const first = async (predicate: string) => (await browser.$$(`-ios predicate string:visible == true AND ${predicate}`))[0];
const keys = (text: string) => browser.execute('mobile: keys', { keys: [...text] }).catch((e: Error) => console.log(`keys: ${e.message}`));

await step('snapshot', async () => {
  await browser.execute('mobile: launchApp', { bundleId: APP });
  await browser.waitUntil(async () => existsSync(`${BRIDGE}/snapshot.json`), { timeout: 120_000, interval: 500 });
  await browser.pause(3000);
  await browser.execute('mobile: terminateApp', { bundleId: APP });
});
await step('run', async () => {
  await open();
  await tap(`name == 'square.and.pencil'`, 10_000);
  await (await find(field)).addValue('From Shortcuts');
  await tap(button('Done'), 5000);
  await browser.pause(1000);
  await dump('done-1');
  await browser.pause(3000);
  await dump('done-4');
});
const add = async (action: string) => {
  await open();
  await tap(`label == 'Create Shortcut'`, 10_000);
  await browser.pause(3000);
  const search = (await first(field)) ?? (await first(`label CONTAINS 'Search'`));
  await search.click();
  await browser.pause(1500);
  await dump(`${action}-focused`);
  await keys(action);
  await browser.pause(3000);
  await dump(`${action}-found`);
  await (await first(`type == 'XCUIElementTypeCell' AND label CONTAINS '${action}'`)).click();
  await browser.pause(3000);
  await dump(`${action}-added`);
};
const play = async (name: string) => {
  await (await first(`type == 'XCUIElementTypeButton' AND (label CONTAINS 'Run' OR label CONTAINS 'Play' OR name CONTAINS 'play')`)).click();
  await browser.pause(5000);
  await dump(`${name}-ran`);
};
await step('new-note', async () => {
  await add('New note');
  await (await first(`label == 'Text'`)).click();
  await browser.pause(1500);
  await dump('new-note-text');
  await keys('With text');
  await browser.pause(1000);
  await dump('new-note-typed');
  await play('new-note');
});
await step('search', async () => {
  await add('Search notes');
  await play('search');
});
await step('open-note', async () => {
  await add('Open note');
  await (await first(`label == 'Note'`)).click();
  await browser.pause(6000);
  await dump('open-note-pick');
});
await step('siri', async () => {
  await browser.execute('mobile: terminateApp', { bundleId: SHORTCUTS });
  for (const text of ['What time is it', 'New note in Journal']) {
    await browser.execute('mobile: pressButton', { name: 'home' });
    await browser.pause(3000);
    await browser.execute('mobile: siriCommand', { text }).catch((e: Error) => console.log(`siri: ${e.message}`));
    for (const at of [2, 6, 12]) {
      await browser.pause(at === 2 ? 2000 : 4000);
      await dump(`siri-${text}-${at}`);
    }
  }
});
const logs = (last: string, predicate: string) => simctl('spawn', UDID, 'log', 'show', '--info', '--last', last, '--predicate', predicate).slice(-300_000);
writeFileSync(`${OUT}/probe.log`, logs('8m', 'process == "IntentsExtension" OR (process == "BackgroundShortcutRunner" AND eventMessage CONTAINS "biswa")'));
writeFileSync(`${OUT}/siri.log`, logs('2m', '(process == "assistantd" OR process == "Siri") AND (messageType == error OR messageType == fault)'));
await browser.deleteSession().catch(() => {});
if (failures.length) process.exit(1);

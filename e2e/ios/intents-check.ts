import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { APP, APP_GROUP, OUT, UDID, browser, failures, find, screenshot, simctl, step, tap } from './app.ts';

const BRIDGE = `${APP_GROUP}/Bridge`;
const ACTIONS = `${BRIDGE}/Actions`;
const actions = () => (existsSync(ACTIONS) ? readdirSync(ACTIONS).map((f) => readFileSync(`${ACTIONS}/${f}`, 'utf8')) : []);
let n = 0;
const dump = async (name: string) => {
  const id = `probe-${String(++n).padStart(2, '0')}-${name}`;
  await screenshot(id).catch(() => {});
  writeFileSync(`${OUT}/${id}.xml`, await browser.getPageSource().catch(String));
  console.log(`${id}: actions ${JSON.stringify(actions())}`);
};
const has = (predicate: string, timeout = 5000) => find(predicate, timeout).then(() => true, () => false);

await step('snapshot', async () => {
  await browser.execute('mobile: launchApp', { bundleId: APP });
  await browser.waitUntil(async () => existsSync(`${BRIDGE}/snapshot.json`), { timeout: 120_000, interval: 500 });
  await browser.pause(3000);
  await dump('journal');
  await browser.execute('mobile: terminateApp', { bundleId: APP });
});
await step('shortcuts', async () => {
  await browser.execute('mobile: launchApp', { bundleId: 'com.apple.shortcuts' });
  await browser.pause(8000);
  await dump('shortcuts');
  if (await has(`type == 'XCUIElementTypeButton' AND label == 'Continue'`)) {
    await tap(`type == 'XCUIElementTypeButton' AND label == 'Continue'`);
    await browser.pause(5000);
    await dump('shortcuts-continued');
  }
});
await step('run', async () => {
  await tap(`label CONTAINS 'New Journal note'`, 10_000);
  await browser.pause(5000);
  await dump('new-note');
});
await step('siri', async () => {
  for (const text of ['New note in Journal', 'Add to today in Journal', 'New note in Journal Dev']) {
    await browser.execute('mobile: siriCommand', { text });
    await browser.pause(6000);
    await dump(`siri-${text.replaceAll(' ', '-')}`);
    await browser.execute('mobile: pressButton', { name: 'home' });
    await browser.pause(2000);
  }
});
await step('editor', async () => {
  await browser.execute('mobile: terminateApp', { bundleId: 'com.apple.shortcuts' });
  await browser.execute('mobile: launchApp', { bundleId: 'com.apple.shortcuts' });
  await browser.pause(5000);
  await dump('again');
  await tap(`label == 'Create Shortcut' OR label == 'New Shortcut' OR label == 'Add'`, 10_000);
  await browser.pause(4000);
  await dump('editor');
});
writeFileSync(`${OUT}/probe.log`, simctl('spawn', UDID, 'log', 'show', '--info', '--last', '8m', '--predicate', 'process == "IntentsExtension" OR process == "linkd" OR process == "siriactionsd" OR eventMessage CONTAINS "com.biswa.journal"'));
await browser.deleteSession().catch(() => {});
if (failures.length) process.exit(1);

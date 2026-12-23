// Journal's widgets in the iOS Simulator (#1105). PROBE
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { BridgeAction, BridgeSnapshot } from '../../src/lib/native/bridge.ts';
import { APP, APP_GROUP, OUT, UDID, browser, failures, find, screenshot, simctl, step } from './app.ts';

const snapshot = () => JSON.parse(readFileSync(`${APP_GROUP}/Bridge/snapshot.json`, 'utf8')) as BridgeSnapshot;
const dump = async (name: string) => {
  await screenshot(name);
  writeFileSync(`${OUT}/${name}.xml`, await browser.getPageSource().catch(String));
};
const press = async (name: string) => {
  await browser.execute('mobile: pressButton', { name });
  await browser.pause(1500);
};
/** The first page of the Home Screen: from another page, or an app, the first press only goes to the Home Screen. */
const home = async () => {
  await press('home');
  await press('home');
};
const hold = (x: number, y: number) => browser.execute('mobile: touchAndHold', { x, y, duration: 2 });
const touch = (x: number, y: number) => browser.execute('mobile: tap', { x, y });
const swipeLeft = () => browser.action('pointer', { parameters: { pointerType: 'touch' } }).move(330, 500).down().move({ x: 60, y: 500, duration: 250 }).up().perform();
const all = (predicate: string) => browser.$$(`-ios predicate string:${predicate}`);
/** Taps the first match. */
async function first(predicate: string, timeout = 15_000) {
  await browser.waitUntil(async () => (await all(predicate).length) > 0, { timeout, timeoutMsg: `timed out waiting for ${predicate}` });
  await (await all(predicate))[0].click();
}
function queue(id: string, type: BridgeAction['type'], text: string) {
  const action: BridgeAction = { id, type, text, createdAt: new Date().toISOString(), source: 'widget' };
  mkdirSync(`${APP_GROUP}/Bridge/Actions`, { recursive: true });
  writeFileSync(`${APP_GROUP}/Bridge/Actions/${id}.json`, JSON.stringify(action));
}
const text = (label: string) => all(`type == 'XCUIElementTypeStaticText' AND label CONTAINS "${label}"`);
const waitForText = (label: string, timeout: number) =>
  browser.waitUntil(async () => (await text(label).length) > 0, { timeout, timeoutMsg: `no ${label} on the Home Screen` });
/** Closes the app and taps the text in the nth widget that shows it. */
async function coldTap(label: string, nth = 0) {
  await browser.execute('mobile: terminateApp', { bundleId: APP });
  await home();
  let seen = 0;
  for (const widget of await all(`type == 'XCUIElementTypeIcon' AND value == 'Widget' AND label == 'Journal Dev'`)) {
    const inside = await widget.$$(`-ios predicate string:type == 'XCUIElementTypeStaticText' AND label CONTAINS "${label}"`);
    if ((await inside.length) === 0 || seen++ !== nth) continue;
    const [at, spot] = [await widget.getLocation(), await inside[0].getLocation()];
    console.log(label, 'widget', at, 'text', spot);
    // A text's place is in the widget.
    await touch(at.x + spot.x + 20, at.y + spot.y + 8);
    return;
  }
  throw new Error(`no widget ${nth} shows ${label}`);
}
// Icons that jiggle never come to rest, which XCTest waits for.
await browser.updateSettings({ waitForIdleTimeout: 0, animationCoolOffTimeout: 0 });

await step('w-launch', async () => {
  await browser.execute('mobile: launchApp', { bundleId: APP });
  await browser.waitUntil(async () => existsSync(`${APP_GROUP}/Bridge/snapshot.json`), { timeout: 120_000 });
  await browser.pause(4000);
});
await step('w-gallery', async () => {
  await home();
  await hold(200, 620);
  for (const [name, size] of [['Today', 'Small'], ['Recent notes', 'Medium'], ['Today', 'Medium']]) {
    await browser.pause(1000);
    await touch(70, 30);
    await browser.pause(1500);
    await first(`type == 'XCUIElementTypeButton' AND label == 'Add Widget'`);
    await browser.pause(3000);
    await first(`type == 'XCUIElementTypeSearchField'`);
    await browser.pause(1000);
    await browser.keys('Journal');
    await browser.pause(3000);
    await first(`label CONTAINS 'Journal Dev' AND type != 'XCUIElementTypeIcon'`);
    await browser.pause(4000);
    const shown = async () => (await all(`visible == true AND label == 'Journal Dev, ${name}' AND value == 'Widget, ${size}'`).length) > 0;
    for (let i = 0; i < 6 && !(await shown()); i++) {
      await swipeLeft();
      await browser.pause(2000);
    }
    await screenshot(`w-gallery-${name}-${size}`);
    if (!(await shown())) console.log('not shown', name, size);
    await first(`type == 'XCUIElementTypeButton' AND label CONTAINS 'Add Widget'`);
    await browser.pause(3000);
  }
  await touch(322, 30);
  await browser.pause(3000);
  await dump('w-home-with-widgets');
});
await step('w-today-prompt', async () => {
  await coldTap(`Write today's note`);
  await browser.waitUntil(async () => snapshot().today.exists, { timeout: 90_000, timeoutMsg: 'no note for today' });
  await browser.pause(3000);
  await dump('w-today-new');
});
await step('w-refresh', async () => {
  queue('w-1', 'new_note', 'Lisbon in May\nTram 28 early, before the queue');
  queue('w-2', 'new_note', 'Books to read\nThe Waves, Stoner, Austerlitz');
  queue('w-3', 'new_note', 'Sunday bread\n500 g flour, 350 g water');
  queue('w-4', 'new_note', 'Garden\nMove the fig before the frost');
  queue('w-5', 'append_today', 'Slow start, then a long walk by the river with Ana.');
  simctl('spawn', UDID, 'notifyutil', '-p', 'group.id.biswa.journal.bridge-action');
  await browser.waitUntil(async () => snapshot().recent.length >= 5, { timeout: 30_000, timeoutMsg: 'the notes are not in the snapshot' });
  await browser.pause(4000);
  console.log(JSON.stringify(snapshot()));
  await home();
  await waitForText('Slow start', 60_000);
  await dump('w-light');
  simctl('ui', UDID, 'appearance', 'dark');
  await browser.pause(4000);
  await screenshot('w-dark');
  simctl('ui', UDID, 'appearance', 'light');
});
await step('w-recent-tap', async () => {
  await coldTap('Lisbon in May');
  await browser.pause(15000);
  await dump('w-recent-opened');
});
await step('w-today-tap', async () => {
  await coldTap('Slow start', 1);
  await browser.pause(15000);
  await dump('w-today-opened');
});
await step('w-tinted', async () => {
  await home();
  await hold(200, 700);
  await browser.pause(1000);
  await touch(70, 30);
  await browser.pause(1500);
  await first(`type == 'XCUIElementTypeButton' AND label == 'Customize'`);
  await browser.pause(3000);
  await first(`label == 'Tinted'`);
  await browser.pause(3000);
  await touch(200, 60);
  await browser.pause(3000);
  await screenshot('w-tinted');
});
await step('w-lock', async () => {
  await browser.execute('mobile: lock');
  await browser.pause(2000);
  await press('home');
  await hold(200, 420);
  await browser.pause(2000);
  await first(`name == 'posterboard-customize-button'`);
  await browser.pause(3000);
  await first(`label == 'Customize Lock Screen Wallpaper'`);
  await browser.pause(4000);
  await touch(196, 87);
  await browser.pause(3000);
  await first(`type == 'XCUIElementTypeCell' AND label == 'Journal Dev, Today, Top Widget'`);
  await browser.pause(3000);
  await dump('w-lock-inline');
  await first(`name == 'close'`).catch(() => console.log('no close'));
  await browser.pause(2000);
  await touch(196, 252);
  await browser.pause(3000);
  await dump('w-lock-widgets');
  await first(`label CONTAINS 'Journal Dev' AND type == 'XCUIElementTypeCell'`);
  await browser.pause(3000);
  await dump('w-lock-journal');
});
await step('w-lock-pick', async () => {
  for (let i = 0; i < 3; i++) {
    const cells = await all(`visible == true AND label CONTAINS 'Journal Dev,'`);
    console.log('cells', await cells.map((cell) => cell.getAttribute('label')));
    await cells[i]?.click();
    await browser.pause(3000);
    await screenshot(`w-lock-pick-${i}`);
    await swipeLeft();
    await browser.pause(1000);
  }
  await dump('w-lock-picked');
});
await step('w-lock-done', async () => {
  for (let i = 0; i < 2; i++) {
    await first(`name == 'close'`, 3000).catch(() => console.log('no close'));
    await browser.pause(1500);
  }
  await touch(322, 30);
  await browser.pause(4000);
  await dump('w-lock-done');
  await press('home');
  await dump('w-lock-screen');
  await browser.execute('mobile: lock');
  await browser.pause(2000);
  await press('home');
  await dump('w-lock-woken');
});
await step('w-midnight', async () => {
  await browser.execute('mobile: terminateApp', { bundleId: APP });
  await browser.execute('mobile: unlock');
  await home();
  await screenshot('w-before-midnight');
  const [real, mark] = [Date.now(), performance.now()];
  const evening = new Date();
  evening.setHours(23, 59, 0, 0);
  const setClock = (ms: number) => execFileSync('sudo', ['date', '-f', '%s', String(Math.round(ms / 1000))], { stdio: 'inherit' });
  setClock(evening.getTime());
  await browser.pause(5000);
  await screenshot('w-2359');
  await browser.pause(75_000);
  await dump('w-0000');
  setClock(real + performance.now() - mark);
  await find(`label == "Write today's note"`, 1000).catch(() => console.log('no prompt'));
});
await browser.deleteSession().catch(() => {});
if (failures.length) process.exit(1);

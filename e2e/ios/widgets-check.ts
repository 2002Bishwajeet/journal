// Journal's widgets in the iOS Simulator (#1105): adds each one from the widget gallery to the Home Screen
// and the Lock Screen, taps it with the app closed, and lets midnight pass. Runs after share-check.ts;
// bridge-check.ts then looks at the same widgets with the notes hidden and signed out. CI only (the
// ios-share job in .github/workflows/ios-safari.yml). The fixed points are for its iPhone 15 (393 x 852).
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import type { BridgeAction, BridgeSnapshot } from '../../src/lib/native/bridge.ts';
import { APP, APP_GROUP, UDID, all, browser, failures, find, home, lockScreen, screenshot, simctl, step, widgetsShow } from './app.ts';

const BRIDGE = `${APP_GROUP}/Bridge`;
const TODAY = 'Slow start, then a long walk by the river with Ana.';
const PROMPT = `Write today's note`;

const snapshot = () => JSON.parse(readFileSync(`${BRIDGE}/snapshot.json`, 'utf8')) as BridgeSnapshot;
/** An action as a widget would queue it. */
function queue(id: string, type: BridgeAction['type'], text: string) {
  const action: BridgeAction = { id, type, text, createdAt: new Date().toISOString(), source: 'widget' };
  mkdirSync(`${BRIDGE}/Actions`, { recursive: true });
  writeFileSync(`${BRIDGE}/Actions/${id}.json`, JSON.stringify(action));
}

const touch = (x: number, y: number) => browser.execute('mobile: tap', { x, y });
const hold = (x: number, y: number) => browser.execute('mobile: touchAndHold', { x, y, duration: 2 });
/** Taps the first match, also one iOS says is not visible, as it does for parts of its own screens. */
async function press(predicate: string) {
  await browser.waitUntil(async () => (await all(predicate).length) > 0, { timeout: 15_000, timeoutMsg: `timed out waiting for ${predicate}` });
  await (await all(predicate))[0].click();
  await browser.pause(4000);
}
/** Swipes Journal's page of the widget gallery to a preview. */
async function preview(name: string, family: string) {
  const shown = `visible == true AND label == 'Journal Dev, ${name}' AND value == 'Widget, ${family}'`;
  for (let i = 0; i < 6 && (await all(shown).length) === 0; i++) {
    await browser.action('pointer', { parameters: { pointerType: 'touch' } }).move(330, 500).down().move({ x: 60, y: 500, duration: 250 }).up().perform();
    await browser.pause(2000);
  }
  await screenshot(`widgets-gallery-${name}-${family}`);
  if ((await all(shown).length) === 0) throw new Error(`no preview of ${name}, ${family}`);
  return shown;
}

const closeApp = () => browser.execute('mobile: terminateApp', { bundleId: APP });
/** Closes the app and taps the nth widget on the Home Screen that shows `label`, on that text. */
async function tapWidget(label: string, nth = 0) {
  await closeApp();
  await home();
  let seen = 0;
  for (const widget of await all(`type == 'XCUIElementTypeIcon' AND value == 'Widget' AND label == 'Journal Dev'`)) {
    const texts = await widget.$$(`-ios predicate string:type == 'XCUIElementTypeStaticText' AND label CONTAINS "${label}"`);
    if ((await texts.length) === 0 || seen++ !== nth) continue;
    // A text's place is in its widget.
    const [at, text] = [await widget.getLocation(), await texts[0].getLocation()];
    return touch(at.x + text.x + 20, at.y + text.y + 8);
  }
  throw new Error(`no widget ${nth} shows ${label}`);
}
/** Closes the app and taps the nth widget of a kind on the Lock Screen. */
async function tapLockWidget(kind: string, nth: number) {
  await closeApp();
  await lockScreen();
  const widget = (await all(`name == 'com.biswa.journal.widgets:${kind}' AND value == 'Widget'`))[nth];
  const [at, size] = [await widget.getLocation(), await widget.getSize()];
  await touch(at.x + size.width / 2, at.y + size.height / 2);
}
const showsNote = (title: string) => find(`label == 'Note title' AND value == "${title}"`, 60_000);
// An empty title field (#1700): its value is nothing, or its placeholder.
const showsNewNote = () => find(`label == 'Note title' AND (value == nil OR value == '' OR value == 'Untitled')`, 60_000);

// Icons that jiggle never come to rest, which XCTest waits for.
await browser.updateSettings({ waitForIdleTimeout: 0, animationCoolOffTimeout: 0 });

await step('widgets-home', async () => {
  await browser.execute('mobile: launchApp', { bundleId: APP });
  await browser.waitUntil(async () => existsSync(`${BRIDGE}/snapshot.json`), { timeout: 120_000, timeoutMsg: 'no snapshot.json' });
  await home();
  await hold(200, 620);
  for (const [name, family] of [['Today', 'Small'], ['Recent notes', 'Medium'], ['Today', 'Medium']]) {
    await browser.pause(1000);
    await touch(70, 30); // Edit
    await browser.pause(1500);
    await press(`type == 'XCUIElementTypeButton' AND label == 'Add Widget'`);
    await press(`type == 'XCUIElementTypeSearchField'`);
    await browser.keys('Journal');
    await browser.pause(3000);
    await press(`label CONTAINS 'Journal Dev' AND type != 'XCUIElementTypeIcon'`);
    await preview(name, family);
    await press(`type == 'XCUIElementTypeButton' AND label CONTAINS 'Add Widget'`);
  }
  await touch(322, 30); // Done
  await widgetsShow(PROMPT, 2);
  await screenshot('widgets-home-prompt');
});

await step('widgets-prompt-tap', async () => {
  await tapWidget(PROMPT);
  await showsNote(snapshot().localDate);
  await browser.waitUntil(async () => snapshot().today.exists, { timeout: 30_000, timeoutMsg: 'no note for today in snapshot.json' });
});

// The app writes a new snapshot, which alone reloads the widgets: the next reload is up to 30 minutes away.
await step('widgets-refresh', async () => {
  queue('widgets-1', 'new_note', 'Lisbon in May\nTram 28 early, before the queue');
  queue('widgets-2', 'new_note', 'Books to read\nThe Waves, Stoner, Austerlitz');
  queue('widgets-3', 'new_note', 'Sunday bread\n500 g flour, 350 g water');
  queue('widgets-4', 'new_note', 'Garden\nMove the fig before the frost');
  queue('widgets-5', 'append_today', TODAY);
  simctl('spawn', UDID, 'notifyutil', '-p', 'group.id.biswa.journal.bridge-action');
  await browser.waitUntil(async () => !snapshot().redacted && JSON.stringify(snapshot().recent).includes('Slow start'), {
    timeout: 30_000,
    timeoutMsg: 'the actions are not in snapshot.json',
  });
  await home();
  await widgetsShow('Slow start', 3);
  await widgetsShow('Lisbon in May', 1);
  await screenshot('widgets-home-light');
  simctl('ui', UDID, 'appearance', 'dark');
  await browser.pause(4000);
  await screenshot('widgets-home-dark');
  simctl('ui', UDID, 'appearance', 'light');
});

await step('widgets-recent-tap', async () => {
  await tapWidget('Lisbon in May');
  await showsNote('Lisbon in May');
});

await step('widgets-today-tap', async () => {
  await tapWidget('Slow start', 2);
  await showsNote(snapshot().localDate);
});

await step('widgets-lock', async () => {
  const addInline = async () => {
    await lockScreen();
    await hold(200, 420);
    await browser.pause(2000);
    await press(`name == 'posterboard-customize-button'`);
    await press(`label == 'Customize Lock Screen Wallpaper'`);
    await touch(196, 87); // The line above the clock
    await browser.pause(3000);
    await screenshot('widgets-gallery-Today-Inline');
    await press(`type == 'XCUIElementTypeCell' AND label == 'Journal Dev, Today, Top Widget'`);
  };
  // The editor can lose the tap when it draws its slots late, and then a second one too: leave it and start over.
  await addInline().catch(async () => {
    await home();
    await addInline();
  });
  await press(`name == 'close'`);
  await touch(196, 252); // The row below the clock
  await browser.pause(3000);
  await press(`type == 'XCUIElementTypeCell' AND label CONTAINS 'Journal Dev'`);
  for (const [name, family] of [['Today', 'Circular'], ['New note', 'Circular'], ['New note', 'Rectangular']]) await press(await preview(name, family));
  await press(`name == 'close'`);
  await press(`name == 'close'`);
  await touch(322, 30); // Done
  await browser.pause(4000);
  await lockScreen();
  await screenshot('widgets-lock');
  for (const kind of ['today', 'new-note']) {
    const count = await all(`name == 'com.biswa.journal.widgets:${kind}' AND value == 'Widget'`).length;
    if (count !== 2) throw new Error(`${count} ${kind} widgets on the Lock Screen, not 2`);
  }
});

await step('widgets-lock-taps', async () => {
  for (const nth of [0, 1]) {
    await tapLockWidget('today', nth);
    await showsNote(snapshot().localDate);
    await tapLockWidget('new-note', nth);
    await showsNewNote();
  }
  await screenshot('widgets-new-note');
  // The new notes push today's out of "Recent notes": it goes back to the top.
  queue('widgets-6', 'append_today', 'Then bread.');
  simctl('spawn', UDID, 'notifyutil', '-p', 'group.id.biswa.journal.bridge-action');
  await browser.waitUntil(async () => snapshot().recent[0]?.title === snapshot().localDate, {
    timeout: 30_000,
    timeoutMsg: `today's note is not the last one changed`,
  });
});

await step('widgets-midnight', async () => {
  await closeApp();
  await home();
  const setClock = (ms: number) => execFileSync('sudo', ['date', '-f', '%s', String(Math.round(ms / 1000))], { stdio: 'inherit' });
  const [real, mark] = [Date.now(), performance.now()];
  try {
    setClock(new Date().setHours(23, 59, 0, 0));
    await browser.pause(5000);
    await widgetsShow('Slow start', 3);
    await browser.pause(60_000);
    await widgetsShow(PROMPT, 2);
    await screenshot('widgets-after-midnight');
    // Only "Recent notes" still has it.
    const old = await all(`visible == true AND type == 'XCUIElementTypeStaticText' AND label CONTAINS 'Slow start'`).length;
    if (old !== 1) throw new Error(`${old} widgets show yesterday's note, not 1`);
  } finally {
    setClock(real + performance.now() - mark);
  }
});

// The Simulator has no StandBy. A tinted Home Screen draws the widgets in the same accented mode.
await step('widgets-tinted', async () => {
  const customize = async () => {
    await home();
    await hold(200, 700);
    await browser.pause(1000);
    await touch(70, 30); // Edit
    await browser.pause(1500);
    await press(`type == 'XCUIElementTypeButton' AND label == 'Customize'`);
  };
  // A slow Simulator can lose the hold or the tap.
  await customize().catch(customize);
  await press(`label == 'Tinted'`);
  await touch(200, 60);
  await browser.pause(3000);
  await screenshot('widgets-tinted');
});

await browser.deleteSession().catch(() => {});
if (failures.length) process.exit(1);

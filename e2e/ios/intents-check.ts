// The App Intents in the iOS Simulator (#1106): runs New note and Add to today from the Shortcuts app
// without text and with it while Journal is closed, and asks Siri. Then opens Journal, checks that each
// text is there once, and runs Search notes and Open note.
// CI only (the ios-intents job in .github/workflows/ios-safari.yml).
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import type { BridgeAction } from '../../src/lib/native/bridge.ts';
import { APP, APP_GROUP, OUT, UDID, all, backTo, browser, failures, find, openMain, screenshot, simctl, step, tap, waitFor } from './app.ts';

const SHORTCUTS = 'com.apple.shortcuts';
const SNAPSHOT = `${APP_GROUP}/Bridge/snapshot.json`;
const ACTIONS = `${APP_GROUP}/Bridge/Actions`;

const queued = () =>
  (existsSync(ACTIONS) ? readdirSync(ACTIONS) : []).map((file) => JSON.parse(readFileSync(`${ACTIONS}/${file}`, 'utf8')) as BridgeAction);

const button = (label: string) => `type == 'XCUIElementTypeButton' AND label == '${label}'`;
const text = (label: string) => `type == 'XCUIElementTypeStaticText' AND label == '${label}'`;
const shown = async (predicate: string) => (await all(`visible == true AND ${predicate}`).length) > 0;
/** Taps the first match: Shortcuts often shows a button and its text with one label. */
async function tapFirst(predicate: string, timeout?: number) {
  await waitFor(predicate, () => shown(predicate), timeout);
  await (await all(`visible == true AND ${predicate}`))[0].click();
}

const launch = (bundleId: string) => browser.execute('mobile: launchApp', { bundleId });
const close = (bundleId: string) => browser.execute('mobile: terminateApp', { bundleId });
/** What the Simulator logged since `start`. */
const logSince = (start: number, predicate: string) =>
  simctl('spawn', UDID, 'log', 'show', '--last', `${Math.ceil((Date.now() - start) / 1000)}`, '--predicate', predicate);

/** Answers an intent that asks for its text. */
async function answer(question: string, value: string) {
  await find(text(question));
  await screenshot(`intents-asks-${value}`);
  await (await find(`type IN {'XCUIElementTypeTextView', 'XCUIElementTypeTextField'}`)).addValue(value);
  await tap(button('Done'));
}

/** Every text an intent queued. Journal has to show each once. */
const added: string[] = [];
/** `run` has to queue `value` and say "Added" without starting Journal. */
async function adds(type: BridgeAction['type'], value: string, run: () => Promise<unknown>) {
  await run();
  await find(text('Added'));
  await screenshot(`intents-added-${value}`);
  const matches = queued().filter((action) => action.text === value);
  if (matches.length !== 1 || matches[0].type !== type) throw new Error(`queued "${value}" as ${JSON.stringify(matches)}`);
  added.push(value);
  // 1: not running, also not in the background.
  if ((await browser.execute('mobile: queryAppState', { bundleId: APP })) !== 1) throw new Error('the intent started Journal');
  await tap(button('Done'));
}

/**
 * Starts Shortcuts and waits until it has indexed the actions of all apps. It asks for that when it
 * starts; in the runs that ran an action or ended Shortcuts before, the list in its editor stayed empty.
 */
async function startShortcuts() {
  await close(SHORTCUTS);
  const start = Date.now();
  await launch(SHORTCUTS);
  const indexed = () =>
    logSince(start, 'process == "siriactionsd" AND eventMessage CONTAINS "Reindex complete"').includes('Reindex complete for request');
  // Each look at the log takes the Simulator's Mac seconds of CPU, which the index needs too.
  await waitFor('the index', indexed, 120_000, 5000).then(
    () => console.log(`Shortcuts had its index ${Date.now() - start} ms after it started`),
    (error: Error) => console.log(`::warning::Shortcuts: ${error.message}`),
  );
}

// Of the whole check: each takes 3 minutes, and a Simulator that never fills the list fails every step.
let emptyLists = 0;
/** Opens a new shortcut on the list of Journal's actions. */
async function journalActions() {
  await startShortcuts();
  await tap(button('Create Shortcut'));
  const app = text('Journal Dev');
  try {
    await waitFor('Journal in the list of actions', async () => (await all(app).length) > 0, 60_000);
  } catch (error) {
    // The editor doesn't fill a list that was empty when it opened.
    if (++emptyLists >= 4) throw error;
    return journalActions();
  }
  const list = await all(`type == 'XCUIElementTypeTable'`)[0];
  for (let swipes = 0; swipes < 8 && !(await shown(app)); swipes++) {
    await browser.execute('mobile: swipe', { direction: 'up', elementId: await list.elementId });
  }
  await tapFirst(app);
}

/** Types into the Text slot of the open shortcut's action. */
async function fillText(value: string) {
  // iOS has the action as one element ("Add , Text,  to today", "Search notes for , Text"): tap along its
  // line until a tap hits the slot.
  const line = await find(`label CONTAINS ', Text'`);
  const [at, size] = [await line.getLocation(), await line.getSize()];
  const y = at.y + size.height / 2;
  const typing = () => shown(`type == 'XCUIElementTypeKeyboard'`);
  for (let x = 120; x < 300 && !(await typing()); x += 35) {
    await browser.execute('mobile: tap', { x, y });
    await browser.pause(1500);
  }
  if (!(await typing())) throw new Error('no tap opened the Text slot');
  // One by one: `keys` holds all the keys of a text down together, which fails on a double letter.
  for (const key of value) await browser.keys(key);
  await screenshot(`intents-typed-${value}`);
  // The keyboard covers Run Shortcut. Its Done comes after the one of the editor, which closes that.
  await (await all(`visible == true AND ${button('Done')}`)).at(-1)!.click();
}

/**
 * Taps `run` after `prepare`. `first` is what the shortcut shows first. iOS runs a shortcut in a process of its
 * own, which at times does not start (runs 51319189587, 51332793233). Nothing has called Journal then, so only
 * that case starts over, once.
 */
async function startShortcut(name: string, run: string, first: string, prepare = async () => {}, startOver = true) {
  await prepare();
  const start = Date.now();
  await tapFirst(run);
  if (!startOver || (await find(first).catch(() => null))) return;
  if (logSince(start, 'process == "BackgroundShortcutRunner"').includes(APP)) return;
  console.log(`::warning::${name}: iOS did not start the shortcut`);
  writeFileSync(`${OUT}/not-started-${name}.log`, logSince(start, 'subsystem == "com.apple.shortcuts"'));
  await startShortcut(name, run, first, prepare, false);
}

/** Runs one of Journal's actions in a new shortcut, with `value` in its Text slot if there is one. */
const runAction = (action: string, first: string, value?: string) =>
  startShortcut(action, button('Run Shortcut'), first, async () => {
    await journalActions();
    await tapFirst(text(action));
    if (value) await fillText(value);
    await screenshot(`intents-shortcut-${action}`);
  });

await step('start', async () => {
  const start = async () => {
    await launch(APP);
    await waitFor('snapshot.json', () => existsSync(SNAPSHOT), 120_000);
  };
  // The first launch on a new Simulator can hang, as in share-check.ts.
  await start().catch(async () => {
    await close(APP);
    await start();
  });
  await browser.pause(3000);
  await close(APP);
  await startShortcuts();
});

await step('without-text', async () => {
  await adds('append_today', 'Water the ferns', async () => {
    await startShortcut('App Shortcut Add to today', `name == 'calendar.badge.plus'`, text('What should I add?'));
    await answer('What should I add?', 'Water the ferns');
  });
  await adds('new_note', 'Oat milk', async () => {
    await startShortcut('App Shortcut New note', `name == 'square.and.pencil'`, text('What should I add?'));
    await answer('What should I add?', 'Oat milk');
  });
});

await step('list', async () => {
  await journalActions();
  for (const action of ['New note', 'Add to today', 'Search notes', 'Open note']) await waitFor(action, () => shown(text(action)));
  await screenshot('intents-list');
});

await step('with-text', async () => {
  await adds('append_today', 'Call the plumber', () => runAction('Add to today', text('Added'), 'Call the plumber'));
  await adds('new_note', 'Paint samples', () => runAction('New note', text('Added'), 'Paint samples'));
});

// Siri in the Simulator can stay silent, so this only warns.
await step('siri', async () => {
  const say = async (phrase: string) => {
    await browser.execute('mobile: pressButton', { name: 'home' });
    await browser.execute('mobile: siriCommand', { text: phrase });
  };
  try {
    // The first request of a new Simulator only wakes Siri.
    await say('What time is it');
    await browser.pause(8000);
    await say('New note in Journal');
    await waitFor('Siri', async () => (await shown(button('Turn On'))) || shown(text('What should I add?')));
    await screenshot('intents-siri-knows-the-phrase');
    if (await shown(button('Turn On'))) await tap(button('Turn On'));
    await find(`label CONTAINS 'What should I add?'`);
    await screenshot('intents-siri-asks');
  } catch (error) {
    console.log(`::warning::siri: ${(error as Error).message}`);
    await screenshot('intents-siri-silent');
  }
  await browser.execute('mobile: pressButton', { name: 'home' });
});

await step('journal', async () => {
  const times = (value: string) => readFileSync(SNAPSHOT, 'utf8').split(value).length - 1;
  await launch(APP);
  await waitFor('Journal to take the actions', () => queued().length === 0, 60_000);
  await waitFor('the texts in snapshot.json', () => added.every((value) => times(value) > 0));
  // Journal starts on its last note, if it had one open. The folders are past the last Back.
  await find(`type == 'XCUIElementTypeButton' AND (label == 'Main' OR label BEGINSWITH 'Back to')`, 60_000);
  await backTo(button('Main'));
  await openMain('Oat milk');
  await screenshot('intents-journal');
  await close(APP);
  await launch(APP);
  await browser.pause(10_000);
  const counts = added.map((value) => `${value}: ${times(value)}`);
  if (added.length !== 4 || added.some((value) => times(value) !== 1)) throw new Error(`not each once: ${counts.join(', ')}`);
  await close(APP);
});

const searchFor = (query: string) => `label == 'Search notes' AND value == '${query}'`;
const searched = async (query: string) => {
  await find(searchFor(query), 60_000);
  // The first match is the text in the field itself.
  await waitFor(`${query} in the results`, async () => (await all(`visible == true AND label CONTAINS '${query}' AND label != 'Search notes'`).length) > 1);
  await screenshot(`intents-search-${query}`);
};
await step('search', async () => {
  await runAction('Search notes', text('What should I look for?'));
  await answer('What should I look for?', 'Oat milk');
  await searched('Oat milk');
  await close(APP);
  await runAction('Search notes', searchFor('Paint samples'), 'Paint samples');
  await searched('Paint samples');
  await close(APP);
});

await step('open-note', async () => {
  await runAction('Open note', `label CONTAINS 'Oat milk'`);
  await tapFirst(`label CONTAINS 'Oat milk'`);
  await waitFor('the note', () => shown(`label == 'Note title' AND value == 'Oat milk'`), 60_000);
  await screenshot('intents-open-note');
});

await close(SHORTCUTS);
await close(APP);
if (failures.length) {
  const log = simctl('spawn', UDID, 'log', 'show', '--info', '--last', '15m', '--predicate', 'process == "IntentsExtension" OR eventMessage CONTAINS "com.biswa.journal"');
  writeFileSync(`${OUT}/intents.log`, log.slice(-2_000_000));
  const index = simctl('spawn', UDID, 'log', 'show', '--last', '45m', '--predicate', 'subsystem == "com.apple.shortcuts" AND category BEGINSWITH "ToolKit"');
  writeFileSync(`${OUT}/shortcuts-index.log`, index.slice(-2_000_000));
}
await browser.deleteSession().catch(() => {});
if (failures.length) process.exit(1);

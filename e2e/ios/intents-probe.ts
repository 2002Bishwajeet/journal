import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { DatabaseSync } from 'node:sqlite';
import { APP, APP_GROUP, OUT, UDID, browser, failures, find, screenshot, simctl, step, tap } from './app.ts';

const BRIDGE = `${APP_GROUP}/Bridge`;
const ACTIONS = `${BRIDGE}/Actions`;
const actions = () => (existsSync(ACTIONS) ? readdirSync(ACTIONS).map((f) => JSON.parse(readFileSync(`${ACTIONS}/${f}`, 'utf8')).text) : []);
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
const field = `type IN {'XCUIElementTypeTextView', 'XCUIElementTypeTextField'}`;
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
await step('today', async () => {
  await open();
  await tap(`name == 'calendar.badge.plus'`, 10_000);
  await find(`label == 'What should I add?'`);
  await (await find(field)).addValue('Today from Shortcuts');
  await tap(button('Done'), 5000);
  await find(`label == 'Added'`);
  await dump('today-added');
});
await step('hold', async () => {
  await open();
  const tile = await find(`name == 'square.and.pencil'`, 10_000);
  await browser.execute('mobile: touchAndHold', { elementId: await tile.elementId, duration: 1.5 });
  await browser.pause(1500);
  await dump('tile-held');
});
await step('page', async () => {
  await open();
  await (await first(`label BEGINSWITH 'Journal Dev'`)).click();
  await browser.pause(2500);
  await dump('app-page');
  const info = await first(`type == 'XCUIElementTypeButton' AND (label CONTAINS[c] 'info' OR name CONTAINS[c] 'info')`);
  if (info) {
    await info.click();
    await browser.pause(2000);
    await dump('app-page-info');
  }
});
await step('editor', async () => {
  await tap(`label CONTAINS[c] 'New Shortcut'`, 5000);
  await browser.pause(4000);
  await dump('editor');
  await (await first(`label == 'Text'`)).click();
  await browser.pause(1500);
  await dump('editor-text');
  await keys('With text');
  await browser.pause(1000);
  await dump('editor-typed');
  await (await first(`label IN {'Run Shortcut', 'Play', 'Run'}`)).click();
  await browser.pause(6000);
  await dump('editor-ran');
  for (const label of ['Done', 'Done']) await (await first(button(label)))?.click().catch(() => {});
  await browser.pause(3000);
  await dump('editor-closed');
});

const DATA = `${homedir()}/Library/Developer/CoreSimulator/Devices/${UDID}/data`;
const plutil = (input: string | Buffer, format: string) => execFileSync('plutil', ['-convert', format, '-o', '-', '-'], { input });
await step('db', async () => {
  await browser.execute('mobile: terminateApp', { bundleId: SHORTCUTS });
  const files = execFileSync('find', [DATA, '-name', '*.sqlite', '-path', '*hortcuts*'], { encoding: 'utf8' }).trim().split('\n');
  console.log(files.map((f) => f.replace(DATA, '')).join('\n'));
  for (const file of files) {
    const db = new DatabaseSync(file);
    const tables = db.prepare(`SELECT name, sql FROM sqlite_master WHERE type IN ('table', 'trigger')`).all() as { name: string; sql: string }[];
    writeFileSync(`${OUT}/schema-${file.split('/').at(-1)}.sql`, tables.map((t) => `${t.sql};`).join('\n'));
    console.log(file.split('/').at(-1), tables.map((t) => `${t.name}=${(db.prepare(`SELECT count(*) AS n FROM "${t.name}"`).get() as { n: number }).n}`).join(' ').slice(0, 3000));
    db.close();
  }
  const db = new DatabaseSync(files.find((f) => f.endsWith('/Shortcuts.sqlite'))!);
  for (const row of db.prepare('SELECT * FROM ZSHORTCUT').all()) console.log(JSON.stringify(row, (_, v) => (v instanceof Uint8Array ? `<${v.length}>` : v)));
  const rows = db.prepare('SELECT Z_PK, ZDATA FROM ZSHORTCUTACTIONS').all() as { Z_PK: number; ZDATA: Uint8Array }[];
  for (const row of rows) writeFileSync(`${OUT}/actions-${row.Z_PK}.plist`, plutil(Buffer.from(row.ZDATA), 'xml1'));
  const last = rows.at(-1)!;
  const search = plutil(Buffer.from(last.ZDATA), 'xml1').toString()
    .replaceAll('NewNoteIntent', 'SearchNotesIntent')
    .replace('<key>text</key>', '<key>query</key>')
    .replace(/<key>ExtensionBundleIdentifier<\/key>\s*<string>[^<]*<\/string>/, '');
  writeFileSync(`${OUT}/actions-search.plist`, search);
  db.prepare('UPDATE ZSHORTCUTACTIONS SET ZDATA = ? WHERE Z_PK = ?').run(plutil(search, 'binary1'), last.Z_PK);
  db.close();
  execFileSync('pkill', ['-9', 'siriactionsd']);
});
await step('search', async () => {
  await open();
  await dump('library');
  await (await first(`type IN {'XCUIElementTypeCell', 'XCUIElementTypeButton'} AND label BEGINSWITH[c] 'New note'`)).click();
  await browser.pause(15_000);
  await dump('search-ran');
});
await step('list', async () => {
  await open();
  await tap(`label == 'Create Shortcut'`, 10_000);
  await browser.pause(45_000);
  await dump('list-late');
  await tap(button('Scripting'), 5000);
  await browser.pause(5000);
  await dump('list-scripting');
});
await step('siri', async () => {
  await browser.execute('mobile: terminateApp', { bundleId: SHORTCUTS });
  await browser.execute('mobile: terminateApp', { bundleId: APP });
  await browser.execute('mobile: pressButton', { name: 'home' });
  await browser.execute('mobile: siriCommand', { text: 'What time is it' });
  await browser.pause(8000);
  await dump('siri-warm');
  await browser.execute('mobile: pressButton', { name: 'home' });
  await browser.pause(2000);
  await browser.execute('mobile: siriCommand', { text: 'New note in Journal' });
  await tap(button('Turn On'), 30_000);
  await browser.pause(6000);
  await dump('siri-asks');
  await browser.execute('mobile: siriCommand', { text: 'Buy oat milk' }).catch((e: Error) => console.log(`siri: ${e.message}`));
  await browser.pause(6000);
  await dump('siri-answered');
  await browser.execute('mobile: pressButton', { name: 'home' });
  await browser.pause(2000);
  await browser.execute('mobile: siriCommand', { text: 'Add to today in Journal' });
  await browser.pause(8000);
  await dump('siri-today-asks');
  await browser.execute('mobile: pressButton', { name: 'home' });
});
await step('journal', async () => {
  await browser.execute('mobile: launchApp', { bundleId: APP });
  await browser.pause(20_000);
  await dump('journal');
  writeFileSync(`${OUT}/snapshot.json`, readFileSync(`${BRIDGE}/snapshot.json`));
});
const logs = (last: string, predicate: string) => simctl('spawn', UDID, 'log', 'show', '--info', '--last', last, '--predicate', predicate).slice(-400_000);
writeFileSync(`${OUT}/toolkit.log`, logs('12m', '(process == "siriactionsd" OR process == "Shortcuts") AND (eventMessage CONTAINS[c] "toolkit" OR eventMessage CONTAINS[c] "index" OR messageType == error)'));
writeFileSync(`${OUT}/probe.log`, logs('12m', 'process == "IntentsExtension" OR (process == "BackgroundShortcutRunner" AND eventMessage CONTAINS "biswa")'));
await browser.deleteSession().catch(() => {});
if (failures.length) process.exit(1);

// Share → Journal in the iOS Simulator (#1018): shares a Safari page, a text and a photo from
// other apps, then opens Journal and checks that each is a note. CI only (the ios-share job in
// .github/workflows/ios-safari.yml); see "iOS Safari" in e2e/README.md.
import { execFileSync, spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { remote } from 'webdriverio';

const OUT = 'test-results/ios-share';
const PAGE = 'http://127.0.0.1:4174/';
const TEXT = 'Pack the blue notebook';
const UDID = process.env.IOS_UDID!;
mkdirSync(OUT, { recursive: true });

const server = createServer((_, res) => {
  res.setHeader('content-type', 'text/html; charset=utf-8');
  res.end(`<!doctype html><meta name="viewport" content="width=device-width"><title>Lisbon trip plan</title>
<h1>Lisbon trip plan</h1><button style="font-size:24px" onclick="navigator.share({ text: '${TEXT}' })">Share text</button>`);
}).listen(4174, '127.0.0.1');

const startSession = () => remote({
  hostname: '127.0.0.1',
  port: 4723,
  logLevel: 'warn',
  connectionRetryTimeout: 240_000,
  connectionRetryCount: 0,
  capabilities: {
    platformName: 'iOS',
    'appium:automationName': 'XCUITest',
    'appium:udid': UDID,
    'appium:usePrebuiltWDA': true,
    'appium:derivedDataPath': process.env.WDA_DERIVED_DATA,
    'appium:wdaLaunchTimeout': 240_000,
    'appium:newCommandTimeout': 300,
  },
});
// The first launch of WebDriverAgent on a new Simulator can hang, as in safari-check.ts.
const browser = await startSession().catch(startSession);

let shots = 0;
const screenshot = (name: string) => browser.saveScreenshot(`${OUT}/${String(++shots).padStart(2, '0')}-${name}.png`);

/** The first shown element that matches the iOS predicate. */
async function find(predicate: string, timeout = 30_000) {
  const el = browser.$(`-ios predicate string:visible == true AND ${predicate}`);
  await el.waitForDisplayed({ timeout, timeoutMsg: `timed out waiting for ${predicate}` });
  return el;
}
const tap = async (predicate: string, timeout?: number) => (await find(predicate, timeout)).click();

const simctl = (...args: string[]) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
const SHARES = `${simctl('get_app_container', UDID, 'com.biswa.journal', 'group.id.biswa.journal').trim()}/Shares`;
/** The shares waiting in the App Group. */
const pendingShares = () => (existsSync(SHARES) ? readdirSync(SHARES).filter((file) => file.endsWith('.json')).length : 0);

/** Picks Journal in the open share sheet and waits for the extension to save the share. */
async function shareToJournal() {
  const before = pendingShares();
  await tap(`type == 'XCUIElementTypeCell' AND label == 'Journal Dev'`);
  await browser.waitUntil(() => pendingShares() > before, { timeout: 30_000, timeoutMsg: 'the extension saved no share' });
  await browser.pause(3000);
}

// "Saved to Journal" shows for a second, too short for a screenshot.
const video = spawn('xcrun', ['simctl', 'io', UDID, 'recordVideo', '--codec=h264', `${OUT}/share.mp4`], { stdio: 'inherit' });

const failures: string[] = [];
/** Runs one step; a failed one leaves a screenshot and the element tree, and the next still runs. */
async function step(name: string, run: () => Promise<unknown>) {
  try {
    await run();
    console.log(`✓ ${name}`);
  } catch (error) {
    failures.push(name);
    console.log(`::error::${name}: ${(error as Error).message}`);
    await screenshot(`${name}-failed`).catch(() => {});
    writeFileSync(`${OUT}/${name}-failed.xml`, await browser.getPageSource().catch(String));
  }
}
const openPage = async () => {
  await browser.execute('mobile: deepLink', { url: PAGE, bundleId: 'com.apple.mobilesafari' });
  await find(`label == 'Share text'`);
};

const sharePage = async () => {
  await openPage();
  await tap(`name == 'ShareButton'`);
  await shareToJournal();
};
const extensionRan = () => simctl('spawn', UDID, 'log', 'show', '--last', '3m', '--predicate', 'process == "ShareExtension"').includes('ShareExtension:');

// A new Simulator can queue the extension's first launch and never start its process. Only then share
// again: a failure of the extension itself still fails the step.
await step('page', () => sharePage().catch((error: Error) => {
  if (extensionRan()) throw error;
  console.log(`::warning::page: iOS did not start the extension (${error.message}), sharing again`);
  return sharePage();
}));
await step('text', async () => {
  await openPage();
  await tap(`label == 'Share text'`);
  await shareToJournal();
});
await step('photo', async () => {
  simctl('addmedia', UDID, 'src/__tests__/fixtures/images/cover-2400.jpg');
  // The first launch on a new Simulator shows "What's New", or hangs on a black screen.
  const start = async () => {
    await browser.execute('mobile: terminateApp', { bundleId: 'com.apple.mobileslideshow' });
    await browser.execute('mobile: launchApp', { bundleId: 'com.apple.mobileslideshow' });
    await tap(`type == 'XCUIElementTypeButton' AND label == 'Continue'`, 90_000);
  };
  await start().catch(start);
  // It asks to send notifications, though not always.
  await tap(`type == 'XCUIElementTypeButton' AND label BEGINSWITH 'Don'`, 20_000).catch(() => {});
  // The Library grid is one element: its last cell is the photo added above. A tap there opens the
  // photo, or first the whole grid, which has an element for each photo.
  await find(`label == 'Library'`);
  await browser.execute('mobile: tap', { x: 353, y: 533 });
  const share = `type == 'XCUIElementTypeButton' AND label == 'Share'`;
  await find(share, 15_000).catch(() => tap(`type == 'XCUIElementTypeImage' AND label BEGINSWITH 'Photo,'`));
  await tap(share);
  await shareToJournal();
});
await step('journal', async () => {
  await browser.execute('mobile: launchApp', { bundleId: 'com.biswa.journal' });
  await tap(`label BEGINSWITH 'Main'`, 120_000);
  await find(`label CONTAINS 'Lisbon trip plan'`);
  await browser.waitUntil(async () => (await browser.$$(`-ios predicate string:type == 'XCUIElementTypeButton' AND label CONTAINS 'Shared Note'`).length) >= 2, {
    timeout: 30_000,
    timeoutMsg: 'the text and the photo are not two notes',
  });
  await screenshot('journal-three-notes');
  await tap(`type == 'XCUIElementTypeButton' AND label CONTAINS 'Shared Note No content'`);
  await browser.pause(3000);
  await screenshot('journal-photo-note');
});

video.kill('SIGINT');
await once(video, 'exit');
if (failures.length) {
  const log = simctl('spawn', UDID, 'log', 'show', '--last', '15m', '--predicate', 'process == "ShareExtension" OR eventMessage CONTAINS "com.biswa.journal"');
  writeFileSync(`${OUT}/extension.log`, log);
}
await browser.deleteSession().catch(() => {});
server.close();
if (failures.length) process.exit(1);

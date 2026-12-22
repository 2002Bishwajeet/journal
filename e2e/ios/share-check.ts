// Share → Journal in the iOS Simulator (#1018): shares a Safari page, a text and a photo from
// other apps, then opens Journal and checks that each is a note. CI only (the ios-share job in
// .github/workflows/ios-safari.yml); see "iOS Safari" in e2e/README.md.
import { mkdirSync, writeFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { remote } from 'webdriverio';

const OUT = 'test-results/ios-share';
const PAGE = 'http://127.0.0.1:4174/';
const TEXT = 'Pack the blue notebook';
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
    'appium:udid': process.env.IOS_UDID,
    'appium:bundleId': 'com.apple.mobilesafari',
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
  const el = browser.$(`-ios predicate string:${predicate}`);
  await el.waitForDisplayed({ timeout, timeoutMsg: `timed out waiting for ${predicate}` });
  return el;
}
const tap = async (predicate: string, timeout?: number) => (await find(predicate, timeout)).click();

/** Picks Journal in the open share sheet and waits for the extension's confirmation. */
async function shareToJournal(name: string) {
  await tap(`type == 'XCUIElementTypeCell' AND label == 'Journal Dev'`);
  await find(`label == 'Saved to Journal'`);
  await screenshot(`${name}-saved`);
  await browser.$(`-ios predicate string:label == 'Saved to Journal'`).waitForExist({ reverse: true, timeout: 15_000 });
}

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

await step('page', async () => {
  await openPage();
  await tap(`name == 'ShareButton'`);
  await shareToJournal('page');
});
await step('text', async () => {
  await openPage();
  await tap(`label == 'Share text'`);
  await shareToJournal('text');
});
await step('photo', async () => {
  await browser.execute('mobile: launchApp', { bundleId: 'com.apple.mobileslideshow' });
  await tap(`label == 'Continue'`, 10_000).catch(() => {});
  await tap(`type == 'XCUIElementTypeImage' AND label BEGINSWITH 'Photo'`);
  await tap(`label == 'Share'`);
  await shareToJournal('photo');
});
await step('journal', async () => {
  await browser.execute('mobile: launchApp', { bundleId: 'com.biswa.journal' });
  await tap(`label BEGINSWITH 'Main'`, 120_000);
  await find(`label CONTAINS 'Lisbon trip plan'`);
  await browser.waitUntil(async () => (await browser.$$(`-ios predicate string:label CONTAINS 'Shared Note'`).length) >= 2, {
    timeout: 30_000,
    timeoutMsg: 'the text and the photo are not two notes',
  });
  await screenshot('journal-three-notes');
});

await browser.deleteSession().catch(() => {});
server.close();
if (failures.length) process.exit(1);

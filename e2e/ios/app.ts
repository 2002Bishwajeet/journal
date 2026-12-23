// The Appium session of the checks in the ios-share job (share-check.ts, widgets-check.ts, bridge-check.ts)
// and the ios-intents job (intents-check.ts), which drive the iOS app in the Simulator and read its App Group
// container from the Mac.
import { execFileSync } from 'node:child_process';
import { mkdirSync, writeFileSync } from 'node:fs';
import { remote } from 'webdriverio';

export const OUT = 'test-results/ios-share';
export const APP = 'com.biswa.journal';
export const UDID = process.env.IOS_UDID!;
mkdirSync(OUT, { recursive: true });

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
// The first launch of WebDriverAgent on a new Simulator can hang, as in safari-check.ts, and the second too.
export const browser = await startSession().catch(startSession).catch(startSession);

let shots = 0;
export const screenshot = (name: string) => browser.saveScreenshot(`${OUT}/${String(++shots).padStart(2, '0')}-${name}.png`);

/** The first shown element that matches the iOS predicate. */
export async function find(predicate: string, timeout = 30_000) {
  const el = browser.$(`-ios predicate string:visible == true AND ${predicate}`);
  await el.waitForDisplayed({ timeout, timeoutMsg: `timed out waiting for ${predicate}` });
  return el;
}
export const tap = async (predicate: string, timeout?: number) => (await find(predicate, timeout)).click();
/** Every match, also those iOS says are not visible. */
export const all = (predicate: string) => browser.$$(`-ios predicate string:${predicate}`);

export const waitFor = (what: string, check: () => boolean | Promise<boolean>, timeout = 30_000, interval = 100) =>
  browser.waitUntil(async () => check(), { timeout, interval, timeoutMsg: `timed out waiting for ${what}` });

/** Goes Back through the app's screens until one has `predicate`. */
export async function backTo(predicate: string) {
  while (!(await find(predicate, 2000).catch(() => null))) await tap(`type == 'XCUIElementTypeButton' AND label BEGINSWITH 'Back to'`);
}

/** Opens the Main folder from the list of folders and waits for `note` in it. */
export async function openMain(note: string) {
  const open = async () => {
    await tap(`type == 'XCUIElementTypeButton' AND label == 'Main'`, 120_000);
    await find(`label CONTAINS '${note}'`);
  };
  // A page that just came up can lose the first tap.
  await open().catch(open);
}

const pressHome = async () => {
  await browser.execute('mobile: pressButton', { name: 'home' });
  await browser.pause(1500);
};
/** Shows the first page of the Home Screen. From an app or another page, the first press only leaves it. */
export async function home() {
  await pressHome();
  await pressHome();
}
/** Locks the Simulator and wakes the Lock Screen. */
export async function lockScreen() {
  // `lock` does nothing on the Lock Screen, and the press then leaves it.
  await browser.execute('mobile: unlock');
  await browser.execute('mobile: lock');
  await browser.pause(2000);
  await pressHome();
}
/** Waits until `count` widgets on the Home Screen show a text that contains `label`. */
export const widgetsShow = (label: string, count: number) =>
  browser.waitUntil(async () => (await all(`visible == true AND type == 'XCUIElementTypeStaticText' AND label CONTAINS "${label}"`).length) >= count, {
    timeout: 60_000,
    timeoutMsg: `fewer than ${count} widgets show "${label}"`,
  });

export const simctl = (...args: string[]) => execFileSync('xcrun', ['simctl', ...args], { encoding: 'utf8', maxBuffer: 1 << 28 });
/** The App Group's folder on the Mac. */
export const APP_GROUP = simctl('get_app_container', UDID, APP, 'group.id.biswa.journal').trim();

export const failures: string[] = [];
/** Runs one step; a failed one leaves a screenshot and the element tree, and the next still runs. */
export async function step(name: string, run: () => Promise<unknown>) {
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

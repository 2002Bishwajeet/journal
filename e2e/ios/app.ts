// The Appium session of the ios-share job's checks (share-check.ts, bridge-check.ts), which drive the
// iOS app in the Simulator and read its App Group container from the Mac.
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

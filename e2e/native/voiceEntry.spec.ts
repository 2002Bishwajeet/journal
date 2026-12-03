import { existsSync } from 'node:fs';
import type { Browser, Page } from '@playwright/test';
import { test, expect, waitForAppReady, withFencedPage } from '../fixtures';
import { assertTestOrigin } from '../support/origin-guard';
import { fakeKeychain } from '../support/fakeKeychain';
import { screenshotInBothThemes } from '../support/actions';

// #1258: the ways into a voice note (long-press menu on the phone, the list header's mic on the desktop,
// the journal://voice deep link) on the scripted engines of #1250. The in-app entry points open the capture
// screen and record at once (the privacy line was answered: `introSeen`); the deep link, which any page or
// app can send, opens it ready and records on a tap. A second entry while recording only brings the screen forward. The tray item and
// the shortcut are native (cargo test); the app side of the tray is the same `tray://voice-note` event.

const PHONE = { width: 390, height: 844 };
const DESKTOP = { width: 1280, height: 800 };
const AUTH = { storageState: 'e2e/fixtures/hermetic-auth.json' };

const SEGMENTS = [
    { text: 'the garden needs fresh soil and I want tomatoes along the fence this spring.', startMs: 0, endMs: 4000 },
    { text: 'the garden shed needs a new lock before the tools go missing again.', startMs: 5000, endMs: 9000 },
];

async function open(browser: Browser, platform: 'ios' | 'macos', body: (page: Page) => Promise<void>, speech = true): Promise<void> {
    await withFencedPage(browser, AUTH, async (page) => {
        await page.addInitScript(
            ({ platform, segments, speech }) => {
                const w = window as unknown as Record<string, unknown>;
                w.__JOURNAL_NATIVE__ = { platform, plugins: [] };
                w.__TAURI_INTERNALS__ = {
                    transformCallback: () => 0,
                    invoke: async (cmd: string) => (cmd === 'plugin:journal-db-key|database_key' ? { key: Array<number>(32).fill(7) } : null),
                };
                // The microphone is already allowed: the privacy line was answered on an earlier launch.
                localStorage.setItem('journal.voice-notes', JSON.stringify({ introSeen: true }));
                if (speech) w.__JOURNAL_VOICE_FAKES__ = { speech: { segments, intervalMs: 150 }, formatter: {} };
            },
            { platform, segments: SEGMENTS, speech },
        );
        await fakeKeychain(page);
        await page.setViewportSize(platform === 'ios' ? PHONE : DESKTOP);
        await page.goto('/');
        await assertTestOrigin(page);
        await waitForAppReady(page);
        // The e2e build sells on desktop: the first launch shows the trial info once.
        const trial = page.getByRole('dialog', { name: 'Try Journal free for 3 days' });
        if (await trial.isVisible().catch(() => false)) await trial.getByRole('button', { name: 'Continue' }).click();
        await body(page);
    });
}

const capture = (page: Page) => page.getByRole('region', { name: 'Voice note' });

async function expectRecording(page: Page) {
    await expect(page).toHaveURL(/\/voice/);
    await expect(capture(page).getByRole('button', { name: 'Pause' })).toBeVisible();
    await expect(capture(page).getByLabel('Transcript')).toContainText('garden needs fresh soil');
}

test.describe('voice note entry points', () => {
    test.skip(!existsSync('native/web/index.ts'), 'needs the private native/ module');

    test('phone: a long press on the New note button offers Voice note, and recording starts', async ({ browser }) => {
        await open(browser, 'ios', async (page) => {
            const fab = page.getByRole('button', { name: 'New note', exact: true }).first();
            await expect(fab).toBeVisible();
            const box = (await fab.boundingBox())!;
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
            await page.mouse.down();
            await page.waitForTimeout(700);
            await page.mouse.up();

            await expect(page.getByRole('button', { name: 'Voice note' })).toBeVisible();
            await expect(page).not.toHaveURL(/\/voice/);
            await screenshotInBothThemes(page, (theme) => `long-press-menu-${theme}-phone.png`);

            await page.getByRole('button', { name: 'Voice note' }).click();
            await expectRecording(page);
            await screenshotInBothThemes(page, (theme) => `capture-${theme}-phone.png`);
        });
    });

    test('desktop: the list header mic opens the capture screen and records, and a second entry only brings it forward', async ({ browser }) => {
        await open(browser, 'macos', async (page) => {
            await screenshotInBothThemes(page, (theme) => `list-header-${theme}-desktop.png`);
            await page.getByRole('button', { name: 'Voice note' }).click();
            await expectRecording(page);

            // Another in-app entry point (the tray, the shortcut) goes to the same route again, asking to start.
            await page.evaluate(() => {
                const state = { ...window.history.state, usr: { start: true, folderId: '06cf9262-4eae-4276-b0d1-8ca3cf5be6f4', tags: [] } };
                window.history.pushState(state, '', '/voice');
                window.dispatchEvent(new PopStateEvent('popstate', { state }));
            });
            await expect(capture(page)).toHaveCount(1);
            await expect(capture(page).getByRole('button', { name: 'Pause' })).toBeVisible();
            await expect(capture(page).getByRole('button', { name: 'Start recording' })).toHaveCount(0);
            await expect(capture(page).getByLabel('Transcript')).toContainText('garden needs fresh soil');
        });
    });

    test('the journal://voice deep link lands on the capture screen ready, and records only on a tap', async ({ browser }) => {
        await open(browser, 'ios', async (page) => {
            // Any page or app can send the link, so it never starts recording by itself (even asking to).
            await page.goto('/voice?start=1');
            await waitForAppReady(page);
            const startButton = capture(page).getByRole('button', { name: 'Start recording' });
            await expect(startButton).toBeVisible();
            await expect(capture(page).getByRole('button', { name: 'Pause' })).toHaveCount(0);
            await startButton.click();
            await expectRecording(page);
        });
    });

    test('without a speech engine none of the entry points show', async ({ browser }) => {
        await open(
            browser,
            'macos',
            async (page) => {
                await expect(page.getByRole('button', { name: 'New note' }).first()).toBeVisible();
                await expect(page.getByRole('button', { name: 'Voice note' })).toHaveCount(0);
            },
            false,
        );
    });
});

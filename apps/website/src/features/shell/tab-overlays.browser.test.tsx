import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./tab-overlays.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('an open panel leaves the screen with its tab and still closes when the tab returns', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        const panel = page.getByRole('dialog', { name: 'Issue details' });
        await panel.waitFor();
        await page.keyboard.press('F2');
        await page.getByText('Pull request tab').waitFor();
        expect(await panel.isVisible()).toBe(false);
        await page.keyboard.press('F2');
        await panel.waitFor();
        await page.keyboard.press('Escape');
        await panel.waitFor({ state: 'detached' });
    } finally {
        await page.close();
    }
});

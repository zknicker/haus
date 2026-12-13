import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./shell-sidebar.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('leaves the macOS desktop strip to the traffic lights', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        await page.locator('.app-shell-titlebar-strip').waitFor({ state: 'attached' });
        expect(await page.locator('.app-shell-titlebar-mark').count()).toBe(0);
        expect(await page.locator('.haus-ghost').count()).toBe(0);
    } finally {
        await page.close();
    }
});

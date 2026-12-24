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

test('the desktop strip holds the window’s Back and Forward in place of the Haus mark', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        const strip = page.locator('.app-shell-titlebar-strip');
        const back = strip.getByRole('button', { name: 'Back' });
        const forward = strip.getByRole('button', { name: 'Forward' });
        await back.click();
        expect(await back.isDisabled()).toBe(true);
        expect(await forward.isEnabled()).toBe(true);
        expect(await strip.getByRole('button', { name: 'Hide sidebar' }).count()).toBe(1);
        expect(await page.getByRole('link', { name: 'Haus' }).count()).toBe(0);
    } finally {
        await page.close();
    }
});

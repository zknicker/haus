import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./run-failure-alert.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('Show on a failed run opens the full error in the box and leaves the steps alone', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        const full = page.getByText('API Error: 529');
        await page.getByText('Overloaded', { exact: true }).waitFor();
        expect(await full.count()).toBe(0);
        await page.getByRole('button', { name: 'Show' }).click();
        await full.waitFor({ timeout: 2000 });
        await page.getByText('Steps opened 0').waitFor({ timeout: 2000 });
        await page.getByRole('button', { name: 'Hide' }).click();
        await full.waitFor({ state: 'detached', timeout: 2000 });
    } finally {
        await page.close();
    }
});

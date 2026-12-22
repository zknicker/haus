import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./agent-page.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

for (const link of ['Agent link', 'Section route']) {
    test(`one press on a re-rendered link opens the Captain chat once: ${link}`, async () => {
        const page = await browser.newPage();
        try {
            await page.goto(new URL('/s/dev/chats/all', server.url).href);
            await page.getByRole('button', { name: 'Rendered 0' }).click();
            await page.getByRole('button', { name: 'Rendered 1' }).click();
            await page.getByRole('button', { name: 'Rendered 2' }).waitFor();
            await page.getByRole('link', { name: link }).click();
            await page.getByText('Captain chat').waitFor({ timeout: 2000 });
            expect(new URL(page.url()).pathname).toBe('/s/dev/captain/agt_1');
            await page.goBack();
            expect(new URL(page.url()).pathname).toBe('/s/dev/chats/all');
        } finally {
            await page.close();
        }
    });
}

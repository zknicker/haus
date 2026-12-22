import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./use-library-selection.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('a renamed row keeps the keyboard, and gets it back under its old name when refused', async () => {
    const { focused, page, rename } = await openPage();
    await rename('zebra');
    await focused('zebra');
    await page.getByRole('button', { name: 'Refuse' }).dispatchEvent('mousedown');
    await focused('apple');
    await page.close();
});

test('a refused rename leaves the keyboard on the row the person moved to', async () => {
    const { focused, page, rename } = await openPage();
    await rename('zebra');
    await focused('zebra');
    await page.locator('[data-key="banana"]').focus();
    await page.getByRole('button', { name: 'Refuse' }).dispatchEvent('mousedown');
    await page.locator('[data-key="apple"]').waitFor();
    await focused('banana');
    expect(await page.locator('[data-key="zebra"]').count()).toBe(0);
    await page.close();
});

async function openPage() {
    const page = await browser.newPage();
    page.setDefaultTimeout(4000);
    await page.goto(server.url.href);
    return {
        focused: (row: string) =>
            page.waitForFunction(
                (key) => document.activeElement?.getAttribute('data-key') === key,
                row
            ),
        page,
        rename: async (name: string) => {
            await page.getByRole('button', { name: 'Rename apple' }).click();
            const input = page.getByRole('textbox', { name: 'Name' });
            await input.fill(name);
            await input.press('Enter');
        },
    };
}

import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./agent-creation-form.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

const loadCaptains = (page: Page) =>
    page.evaluate(() => window.dispatchEvent(new Event('captains-loaded')));

test('Captains that load while the form is open set the machine and keep the typed name', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        const name = page.getByRole('textbox', { name: 'Name' });
        await name.fill('Scout');
        await page.getByText('Laptop').first().waitFor();

        await loadCaptains(page);

        await page.getByText('Studio').first().waitFor();
        expect(await name.inputValue()).toBe('Scout');
    } finally {
        await page.close();
    }
});

test('a machine the person picked stays when Captains load', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        await page.getByText('Opus').first().click();
        await page.getByText('Haiku').last().click();

        await loadCaptains(page);

        await page.getByRole('textbox', { name: 'Name' }).fill('Scout');
        await page.getByText('Laptop').first().waitFor();
        await page.getByText('Haiku').first().waitFor();
    } finally {
        await page.close();
    }
});

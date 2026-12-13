import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./workspace-tab.fixture.tsx', import.meta.url)),
        '<style>.workspace-tab__label{display:block;width:100px;overflow:hidden;white-space:nowrap}</style><div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('a tab label re-observes a new title and measures overflow after layout', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        const label = page.locator('.workspace-tab__label');
        await label.getByText('general', { exact: true }).waitFor();
        expect(await label.getAttribute('data-overflowing')).toBeNull();
        await page.getByRole('button', { name: 'Rename tab' }).click();
        await page.locator('html[data-overflow-at-commit="false"]').waitFor();
        await page.locator('.workspace-tab__label[data-overflowing="true"]').waitFor();
        expect(await label.textContent()).toBe('a much longer channel name');
    } finally {
        await page.close();
    }
});

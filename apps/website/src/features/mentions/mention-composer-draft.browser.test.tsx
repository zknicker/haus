import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./mention-composer-draft.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('a message that fails to send comes back with its mention, and clearing it drops the mention', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        const editor = page.getByRole('textbox', { name: 'Message' });
        const tagged = page.locator('output');
        await editor.getByText('look at this').waitFor();
        expect(await tagged.textContent()).toBe('agent://agt_cove');

        await page.getByRole('button', { name: 'Send' }).click();
        await tagged.and(page.locator(':empty')).waitFor({ state: 'attached' });

        await page.getByRole('button', { name: 'Fail' }).click();
        await editor.getByText('look at this').waitFor();
        expect(await tagged.textContent()).toBe('agent://agt_cove');

        await editor.press('ControlOrMeta+a');
        await editor.press('Backspace');
        await tagged.and(page.locator(':empty')).waitFor({ state: 'attached' });
    } finally {
        await page.close();
    }
});

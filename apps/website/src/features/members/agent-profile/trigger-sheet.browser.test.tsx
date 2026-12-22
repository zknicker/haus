import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./trigger-sheet.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('a half written Trigger is still there after Escape, and Cancel throws it away', async () => {
    const { name, open, page, sheet } = await openPage();
    await open('new');
    await name.fill('Deploy finished');
    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached' });

    await open('new');
    expect(await name.inputValue()).toBe('Deploy finished');
    await page.getByRole('button', { name: 'Cancel' }).click();
    await sheet.waitFor({ state: 'detached' });

    await open('new');
    expect(await name.inputValue()).toBe('');
    await page.close();
});

test('a new Trigger keeps the keyboard in its sheet and shows its secret only once', async () => {
    const { name, open, page, sheet } = await openPage();
    await open('new');
    await name.fill('Gamma');
    await sheet.locator('[data-slot="select-trigger"]').press('Enter');
    await page.getByRole('option', { name: 'Webhook' }).press('Enter');
    await name.press('Enter');
    await page.waitForFunction(() => window.sent.includes('trigger.create'));
    await page.evaluate(() => window.create('Gamma', 'shown-once'));
    const secret = page.getByText('shown-once');
    await secret.first().waitFor();
    expect(await sheet.evaluate((dialog) => dialog.contains(document.activeElement))).toBe(true);

    await page.keyboard.press('Escape');
    await sheet.waitFor({ state: 'detached' });
    await open('Gamma');
    expect(await secret.count()).toBe(0);
    await page.close();
});

test('a refused delete is said in a notice, not on the Trigger opened next', async () => {
    const { open, page, sheet } = await openPage();
    await open('Alpha');
    await page.getByRole('button', { exact: true, name: 'Delete' }).click();
    await page.getByRole('button', { name: 'Delete Trigger' }).click();
    await sheet.waitFor({ state: 'detached' });

    await open('Beta');
    await page.evaluate(() => window.refuse('trigger.delete', 'Not today.'));
    await page.getByText('Not today.').waitFor();
    expect(await sheet.getByText('Not today.').count()).toBe(0);
    expect(await sheet.getByRole('heading', { name: 'Beta' }).count()).toBe(1);
    await page.close();
});

async function openPage() {
    const page = await browser.newPage({ viewport: { height: 900, width: 1440 } });
    page.setDefaultTimeout(4000);
    await page.goto(server.url.href);
    return {
        name: page.getByRole('textbox', { name: 'Name' }),
        open: (title: string) => page.getByRole('button', { name: `Open ${title}` }).click(),
        page,
        sheet: page.getByRole('dialog'),
    };
}

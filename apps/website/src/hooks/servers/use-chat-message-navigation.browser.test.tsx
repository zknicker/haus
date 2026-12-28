import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./use-chat-message-navigation.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('a reveal flashes the message in its own transcript, never another copy in the window', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        await page.getByRole('button', { name: 'Reveal loaded message' }).click();
        await page.locator('#message.chat-message-flash').waitFor();
        expect(await page.locator('#duplicate.chat-message-flash').count()).toBe(0);
        expect(await page.locator('#result').textContent()).toBe('true:false');
    } finally {
        await page.close();
    }
});

test('a reveal jumps through the transcript scroller, so it stops following the end', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        await page.getByRole('button', { name: 'Jump to message' }).click();
        await page.locator('#jump').getByText('turn:m1', { exact: true }).waitFor();
    } finally {
        await page.close();
    }
});

test('a jump opens the folded row that holds the message', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        const row = page.getByRole('button', { name: 'Folded row' });
        expect(await row.getAttribute('aria-expanded')).toBe('false');
        await page.getByRole('button', { name: 'Jump to folded message' }).click();
        await page.locator('#folded.chat-message-flash').waitFor({ state: 'visible' });
        expect(await row.getAttribute('aria-expanded')).toBe('true');
    } finally {
        await page.close();
    }
});

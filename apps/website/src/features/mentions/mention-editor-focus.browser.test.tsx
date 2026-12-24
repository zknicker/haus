import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./mention-editor-focus.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('a chat that finishes loading leaves the cursor on the side in use', () =>
    withWindow(async (page) => {
        await page.getByLabel('Right side').focus();
        await press(page, 'Load');
        await page.getByRole('textbox', { name: 'Message Old name' }).waitFor();
        expect(await focusedLabel(page)).toBe('Right side');
    }));

test('a renamed Task keeps its draft and leaves the cursor alone', () =>
    withWindow(async (page) => {
        await press(page, 'Go left');
        await press(page, 'Load');
        await page.getByRole('textbox', { name: 'Message Old name' }).waitFor();
        expect(await focusedLabel(page)).toBe('Message Old name');
        await page.keyboard.type('half a thought');

        await page.getByLabel('Right side').focus();
        await press(page, 'Rename');
        const renamed = page.getByRole('textbox', { name: 'Message New name' });
        await renamed.waitFor();
        expect(await focusedLabel(page)).toBe('Right side');
        expect(await renamed.textContent()).toBe('half a thought');
    }));

async function withWindow(run: (page: Page) => Promise<void>) {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        await run(page);
    } finally {
        await page.close();
    }
}

function press(page: Page, name: string) {
    return page.getByRole('button', { name }).dispatchEvent('click');
}

function focusedLabel(page: Page) {
    return page.evaluate(async () => {
        const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        await nextFrame();
        await nextFrame();
        return document.activeElement?.getAttribute('aria-label') ?? null;
    });
}

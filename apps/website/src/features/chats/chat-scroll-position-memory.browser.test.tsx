import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./chat-scroll-position-memory.fixture.ts', import.meta.url)),
        `<div id="viewport" style="height:120px;overflow:auto">
            <div data-slot="message-scroller-item" data-message-id="turn:m1">
                <div data-message-id="m1" style="height:80px"></div>
                <div data-message-id="m2" style="height:80px"></div>
                <div data-message-id="m3" style="height:80px"></div>
                <div data-message-id="m4" style="height:80px"></div>
            </div>
        </div>`
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('saves the visible message and its offset within a grouped turn', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        const position = await page.locator('#viewport').evaluate((viewport) => {
            if (!(viewport instanceof HTMLElement)) {
                throw new Error('Missing transcript viewport');
            }
            viewport.scrollTop = 105;
            return window.readFixtureScrollPosition(viewport);
        });
        expect(position).toEqual({
            atEnd: false,
            messageId: 'm2',
            offset: -25,
            rowId: 'turn:m1',
        });
    } finally {
        await page.close();
    }
});

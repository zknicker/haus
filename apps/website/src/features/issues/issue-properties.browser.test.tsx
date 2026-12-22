import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Locator } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./issue-properties.fixture.tsx', import.meta.url)),
        '<div id="root" style="padding: 120px 0 0 400px"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

const opens: Array<[string, (trigger: Locator) => Promise<void>]> = [
    ['a press', (trigger) => trigger.click()],
    ['the keyboard', (trigger) => trigger.press('Enter')],
];

for (const [name, open] of opens) {
    test(`the due date calendar opens under its date with ${name}`, async () => {
        const page = await browser.newPage({ viewport: { height: 900, width: 1440 } });
        try {
            await page.goto(server.url.href);
            const trigger = page.getByRole('button', { name: 'Calendar' });
            await open(trigger);
            const calendar = page.getByRole('dialog');
            await calendar.getByRole('grid').waitFor({ timeout: 2000 });
            const from = await trigger.boundingBox();
            const at = await calendar.boundingBox();
            if (!(from && at)) {
                throw new Error('The date or its calendar has no box.');
            }
            expect(Math.abs(at.x - from.x)).toBeLessThan(16);
            expect(at.y).toBeGreaterThanOrEqual(from.y + from.height);
            expect(at.y - from.y - from.height).toBeLessThan(16);
        } finally {
            await page.close();
        }
    });
}

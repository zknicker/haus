import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./capy-sidebar-nav.fixture.tsx', import.meta.url)),
        '<div id="root"></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('the grid shows pending decisions and opens four links with keyboard navigation', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(new URL('/s/render?pending', server.url).href);
        const trigger = page.getByRole('button', { name: 'Sections, 1 Decision' });
        await trigger.press('Enter');
        const menu = page.getByRole('menu', { name: 'Sections' });
        await menu.waitFor();
        expect(await menu.getByRole('menuitem', { name: 'Inbox, 1 Decision' }).count()).toBe(1);
        expect(
            await menu
                .getByRole('menuitem')
                .evaluateAll((items) => items.map((item) => item.getAttribute('href')))
        ).toEqual([
            '/s/render/inbox',
            '/s/render/issues',
            '/s/render/artifacts',
            '/s/render/activity',
        ]);
        await page.keyboard.press('Escape');
        await menu.waitFor({ state: 'hidden' });
        expect(await trigger.evaluate((button) => button === document.activeElement)).toBe(true);
    } finally {
        await page.close();
    }
});

test('Work covers Issues and the task list, while a task has its own sidebar row', async () => {
    const page = await browser.newPage();
    try {
        for (const [path, current] of [
            ['activity', 'Activity'],
            ['issues/GEN-1', 'Work'],
            ['tasks', 'Work'],
            ['tasks/k3mq7xta', null],
        ] as const) {
            await page.goto(new URL('/s/render/' + path, server.url).href);
            await page.getByRole('button', { name: 'Sections', exact: true }).click();
            const menu = page.getByRole('menu', { name: 'Sections' });
            await menu.waitFor();
            expect(
                await menu
                    .locator('[aria-current="page"]')
                    .evaluateAll((items) => items.map((item) => item.ariaLabel))
            ).toEqual(current ? [current] : []);
        }
    } finally {
        await page.close();
    }
});

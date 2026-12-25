import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Locator } from '@playwright/test';
import { serveBrowserFixture } from '../../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    const styles = await Bun.file(
        new URL('./heroui.min.css', import.meta.resolve('@heroui/styles/css'))
    ).text();
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./task-panel-indicator.fixture.tsx', import.meta.url)),
        `<style>${styles}</style><div id="root"></div>`
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

test('the indicator lands under a tab that is added and selected at once', async () => {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        const app = page.getByRole('tab', { name: 'localhost:3000' });
        await page.getByRole('button', { name: 'Start the app' }).click();
        await app.waitFor();
        expect(await app.getAttribute('aria-selected')).toBe('true');
        expect(await settledIndicatorOffset(app)).toBeLessThan(1);

        const overview = page.getByRole('tab', { name: 'Overview' });
        await overview.click();
        expect(await settledIndicatorOffset(overview)).toBeLessThan(1);
    } finally {
        await page.close();
    }
});

function settledIndicatorOffset(tab: Locator) {
    return tab.evaluate(async (element) => {
        const nextFrame = () => new Promise((resolve) => requestAnimationFrame(resolve));
        await nextFrame();
        await nextFrame();
        const indicator = element.querySelector('[data-slot="tabs-indicator"]');
        if (!indicator) {
            return Number.POSITIVE_INFINITY;
        }
        await Promise.allSettled(indicator.getAnimations().map((animation) => animation.finished));
        return Math.abs(
            indicator.getBoundingClientRect().left - element.getBoundingClientRect().left
        );
    });
}

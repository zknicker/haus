import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./halloween-sky-loop.fixture.ts', import.meta.url)),
        '<canvas id="sky" style="width:200px;height:40px"></canvas>'
    );
    browser = await chromium.launch({
        args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'],
        channel: 'chrome',
        headless: true,
    });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

async function withSky(run: (page: Page) => Promise<void>) {
    const page = await browser.newPage();
    try {
        await page.clock.install();
        await page.goto(server.url.href);
        await page.waitForFunction(() => Boolean(window.halloweenSkyFixture));
        await page.clock.runFor(240);
        await run(page);
    } finally {
        await page.close();
    }
}

test('draws while visible and focused, and holds still while blurred', () =>
    withSky(async (page) => {
        const running = await page.evaluate(() => window.halloweenSkyFixture.time());
        if (running === null) {
            throw new Error('Sky animation did not draw');
        }
        expect(running).toBeGreaterThan(600);
        await page.clock.runFor(160);
        expect(await page.evaluate(() => window.halloweenSkyFixture.time())).toBeGreaterThan(
            running
        );

        await page.evaluate(() => window.halloweenSkyFixture.blur());
        await page.clock.runFor(160);
        const held = await page.evaluate(() => window.halloweenSkyFixture.time());
        await page.clock.runFor(240);
        expect(await page.evaluate(() => window.halloweenSkyFixture.time())).toBe(held);
    }));

test('rebuilds on a restored context instead of going blank for good', () =>
    withSky(async (page) => {
        expect(await page.evaluate(() => window.halloweenSkyFixture.loseContext())).toBe(true);
        expect(await page.evaluate(() => window.halloweenSkyFixture.time())).toBeNull();
        await page.evaluate(() => window.halloweenSkyFixture.restoreContext());
        await page.clock.runFor(160);
        expect(await page.evaluate(() => window.halloweenSkyFixture.time())).toBeGreaterThan(600);
    }));

test('stopping releases the WebGL context and ignores subsequent focus', () =>
    withSky(async (page) => {
        expect(await page.evaluate(() => window.halloweenSkyFixture.time())).toBeGreaterThan(600);
        await page.evaluate(() => window.halloweenSkyFixture.stop());
        await page.clock.runFor(160);
        await page.waitForFunction(() => window.halloweenSkyFixture.isLost());
        await page.evaluate(() => {
            window.dispatchEvent(new Event('focus'));
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.clock.runFor(160);
        expect(await page.evaluate(() => window.halloweenSkyFixture.time())).toBeNull();
    }));

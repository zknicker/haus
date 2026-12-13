import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { serveBrowserFixture } from '../../../test-support/browser.fixture.ts';
import { clockStart } from './frame-loop.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./frame-loop.fixture.ts', import.meta.url)),
        '<div id="roofline" style="width:200px;height:40px">Roofline</div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

async function withFramePage(
    run: (page: Page) => Promise<void>,
    reducedMotion: 'reduce' | 'no-preference' = 'no-preference'
) {
    const page = await browser.newPage({ reducedMotion });
    try {
        await page.clock.install();
        await page.goto(server.url.href);
        await page.waitForFunction(() => Boolean(window.rooflineFrameFixture));
        await run(page);
    } finally {
        await page.close();
    }
}

test('draws on its own clock while focused, and holds its frame while blurred', () =>
    withFramePage(async (page) => {
        await page.evaluate(() => window.rooflineFrameFixture.start());
        await page.clock.runFor(240);
        const running = await page.evaluate(() => window.rooflineFrameFixture.drawn());
        expect(running[0]).toEqual([clockStart, 'running']);
        expect(running.length).toBeGreaterThan(1);
        expect(running.at(-1)?.[0]).toBeGreaterThan(clockStart);

        await page.evaluate(() => window.rooflineFrameFixture.blur());
        await page.clock.runFor(120);
        const held = await page.evaluate(() => window.rooflineFrameFixture.drawn());
        expect(held.at(-1)?.[1]).toBe('held');
        await page.clock.runFor(240);
        expect(await page.evaluate(() => window.rooflineFrameFixture.drawn())).toEqual(held);

        await page.evaluate(() => window.rooflineFrameFixture.wake());
        await page.clock.runFor(40);
        expect(await page.evaluate(() => window.rooflineFrameFixture.drawn())).toEqual([
            ...held,
            ...held.slice(-1),
        ]);
    }));

test('runs every display frame while asked, then returns to its beat', () =>
    withFramePage(async (page) => {
        await page.evaluate(() => window.rooflineFrameFixture.start({ displayRate: true }));
        await page.clock.runFor(160);
        const burst = await page.evaluate(() => window.rooflineFrameFixture.drawn());
        expect(burst.length).toBeGreaterThan(4);
        await page.evaluate(() => window.rooflineFrameFixture.displayRate(false));
        await page.clock.runFor(160);
        const resumed = await page.evaluate(() => window.rooflineFrameFixture.drawn());
        expect(resumed.length - burst.length).toBeGreaterThan(0);
        expect(resumed.length - burst.length).toBeLessThan(4);
    }));

test('display rate still stops while blurred', () =>
    withFramePage(async (page) => {
        await page.evaluate(() => {
            window.rooflineFrameFixture.blur();
            return window.rooflineFrameFixture.start({ displayRate: true });
        });
        await page.clock.runFor(200);
        const frames = await page.evaluate(() => window.rooflineFrameFixture.drawn());
        expect(frames.at(-1)).toEqual([clockStart, 'held']);
        await page.clock.runFor(200);
        expect(await page.evaluate(() => window.rooflineFrameFixture.drawn())).toEqual(frames);
    }));

test('reduced motion gets one still frame, redrawn only when woken', () =>
    withFramePage(async (page) => {
        await page.evaluate(() => window.rooflineFrameFixture.start({ displayRate: true }));
        await page.clock.runFor(200);
        const still = await page.evaluate(() => window.rooflineFrameFixture.drawn());
        expect(still.at(-1)).toEqual([clockStart, 'still']);
        await page.clock.runFor(200);
        expect(await page.evaluate(() => window.rooflineFrameFixture.drawn())).toEqual(still);
        await page.evaluate(() => window.rooflineFrameFixture.wake());
        await page.clock.runFor(40);
        expect(await page.evaluate(() => window.rooflineFrameFixture.drawn())).toEqual([
            ...still,
            [clockStart, 'still'],
        ]);
    }, 'reduce'));

test('draws nothing until the caller is ready', () =>
    withFramePage(async (page) => {
        await page.evaluate(() => window.rooflineFrameFixture.start({ ready: false }));
        await page.clock.runFor(160);
        expect(await page.evaluate(() => window.rooflineFrameFixture.drawn())).toEqual([]);
        await page.evaluate(() => window.rooflineFrameFixture.ready());
        await page.clock.runFor(40);
        expect(await page.evaluate(() => window.rooflineFrameFixture.drawn())).toHaveLength(1);
    }));

test('stopping cancels the next frame and subsequent focus and layout signals', () =>
    withFramePage(async (page) => {
        await page.evaluate(() => {
            void window.rooflineFrameFixture.start({ displayRate: true });
            window.rooflineFrameFixture.stop();
            window.rooflineFrameFixture.blur();
            window.dispatchEvent(new Event('focus'));
            document.dispatchEvent(new Event('visibilitychange'));
        });
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.clock.runFor(200);
        expect(await page.evaluate(() => window.rooflineFrameFixture.drawn())).toEqual([]);
    }));

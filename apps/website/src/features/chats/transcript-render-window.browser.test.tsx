import { afterAll, beforeAll, expect, test } from 'bun:test';
import { fileURLToPath } from 'node:url';
import { type Browser, chromium, type Page } from '@playwright/test';
import { serveBrowserFixture } from '../../test-support/browser.fixture.ts';

let browser: Browser;
let server: Awaited<ReturnType<typeof serveBrowserFixture>>;

beforeAll(async () => {
    server = await serveBrowserFixture(
        fileURLToPath(new URL('./transcript-render-window.fixture.ts', import.meta.url)),
        '<div data-slot="message-scroller-viewport" style="height:200px;overflow:auto"><div style="height:1000px"></div><button id="transcript-placeholder" data-rendered="false" style="height:20px">Placeholder row</button><div style="height:800px"></div></div>'
    );
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser?.close();
    await server?.stop();
});

async function withTranscriptPage(run: (page: Page) => Promise<void>) {
    const page = await browser.newPage();
    try {
        await page.goto(server.url.href);
        await page.waitForFunction(() => Boolean(window.transcriptWindowFixture));
        await run(page);
    } finally {
        await page.close();
    }
}

test('opens at the end with only the rows that fill the opening viewport', () =>
    withTranscriptPage(async (page) => {
        const rendered = await page.evaluate(() => {
            const { budget, createTranscriptRenderWindow, end, renderedIds, turns } =
                window.transcriptWindowFixture;
            const rows = turns(1, 20);
            const renderWindow = createTranscriptRenderWindow();
            renderWindow.admit(rows, end, budget);
            return renderedIds(renderWindow, rows);
        });
        expect(rendered).toEqual(['m14', 'm15', 'm16', 'm17', 'm18', 'm19', 'm20']);
    }));

test('opens around the row the scroll memory restores', () =>
    withTranscriptPage(async (page) => {
        const rendered = await page.evaluate(() => {
            const { budget, createTranscriptRenderWindow, renderedIds, turns } =
                window.transcriptWindowFixture;
            const rows = turns(1, 40);
            const renderWindow = createTranscriptRenderWindow();
            renderWindow.admit(rows, { kind: 'row', rowId: 'm20' }, budget);
            return renderedIds(renderWindow, rows);
        });
        expect(rendered).toEqual(['m16', 'm17', 'm18', 'm19', 'm20', 'm21', 'm22', 'm23']);
    }));

test('new messages at a rendered end render at once; an older page waits for the viewport', () =>
    withTranscriptPage(async (page) => {
        const { rendered, showsDivider } = await page.evaluate(() => {
            const { budget, createTranscriptRenderWindow, divider, end, renderedIds, turns } =
                window.transcriptWindowFixture;
            const renderWindow = createTranscriptRenderWindow();
            renderWindow.admit(turns(11, 20), end, budget);
            const olderDay = divider('day:older');
            const grown = [olderDay, ...turns(1, 22)];
            renderWindow.admit(grown, end, budget);
            return {
                rendered: renderedIds(renderWindow, grown),
                showsDivider: renderWindow.isRendered(olderDay),
            };
        });
        expect(rendered).toContain('m21');
        expect(rendered).toContain('m22');
        expect(rendered.filter((id) => Number(id.slice(1)) <= 10)).toEqual([]);
        expect(showsDivider).toBe(true);
    }));

test('an older page reaching the rendered top renders the rows that land next to it', () =>
    withTranscriptPage(async (page) => {
        const rendered = await page.evaluate(() => {
            const { budget, createTranscriptRenderWindow, end, renderedIds, turns } =
                window.transcriptWindowFixture;
            const renderWindow = createTranscriptRenderWindow();
            renderWindow.admit(turns(11, 14), end, budget);
            const grown = turns(1, 14);
            renderWindow.admit(grown, end, budget);
            return renderedIds(renderWindow, grown);
        });
        expect(rendered).toEqual(['m7', 'm8', 'm9', 'm10', 'm11', 'm12', 'm13', 'm14']);
    }));

test('a turn whose id changes when an older message joins it stays rendered', () =>
    withTranscriptPage(async (page) => {
        expect(
            await page.evaluate(() => {
                const { budget, createTranscriptRenderWindow, end, turn } =
                    window.transcriptWindowFixture;
                const renderWindow = createTranscriptRenderWindow();
                renderWindow.admit([turn('t-new', ['m5', 'm6'])], end, budget);
                const merged = turn('t-old', ['m4', 'm5', 'm6']);
                renderWindow.admit([merged], end, budget);
                return renderWindow.isRendered(merged);
            })
        ).toBe(true);
    }));

test('a reveal renders the rows around its message and says whether it rendered anything', () =>
    withTranscriptPage(async (page) => {
        const result = await page.evaluate(() => {
            const { budget, createTranscriptRenderWindow, end, renderedIds, turns } =
                window.transcriptWindowFixture;
            const rows = turns(1, 40);
            const renderWindow = createTranscriptRenderWindow();
            renderWindow.admit(rows, end, budget);
            let notified = 0;
            renderWindow.subscribe(() => {
                notified += 1;
            });
            return {
                first: renderWindow.renderAroundMessage(rows, 'm5-message', budget),
                rendered: renderedIds(renderWindow, rows).filter((id) => Number(id.slice(1)) < 34),
                second: renderWindow.renderAroundMessage(rows, 'm5-message', budget),
                missing: renderWindow.renderAroundMessage(rows, 'missing', budget),
                notified,
            };
        });
        expect(result).toEqual({
            first: true,
            rendered: ['m1', 'm2', 'm3', 'm4', 'm5', 'm6', 'm7', 'm8'],
            second: false,
            missing: false,
            notified: 1,
        });
    }));

test('a placeholder renders once it nears the viewport, before it comes into view', () =>
    withTranscriptPage(async (page) => {
        expect(
            await page.evaluate(() => {
                window.transcriptObservation = window.transcriptWindowFixture.open();
                return window.transcriptObservation.rendered();
            })
        ).toBe(false);
        await page.evaluate(() => window.transcriptObservation?.scrollNear());
        await page.locator('#transcript-placeholder[data-rendered="true"]').waitFor();
        expect(
            await page.locator('#transcript-placeholder').getAttribute('data-notifications')
        ).toBe('1');
    }));

test('a disconnect pauses watching and a connect resumes the same placeholders', () =>
    withTranscriptPage(async (page) => {
        await page.evaluate(() => {
            const observation = window.transcriptWindowFixture.open();
            window.transcriptObservation = observation;
            observation.disconnect();
            observation.scrollIntoView();
        });
        await page.locator('#transcript-placeholder').click();
        expect(await page.evaluate(() => window.transcriptObservation?.rendered())).toBe(false);
        await page.evaluate(() => window.transcriptObservation?.connect());
        await page.locator('#transcript-placeholder[data-rendered="true"]').waitFor();
    }));

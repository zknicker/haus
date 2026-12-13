import { afterAll, beforeAll, expect, test } from 'bun:test';
import { type Browser, chromium } from '@playwright/test';
import { renderToStaticMarkup } from 'react-dom/server';
import {
    defaultThemeCss,
    createGeometryPage,
    baseTextCss,
    referenceChipCss,
} from '../chats/chat-rendering-geometry-support.fixture.tsx';
import { ReferenceChip } from './reference-chip.tsx';

let browser: Browser;

beforeAll(async () => {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser.close();
});

function newGeometryPage(body: string) {
    return createGeometryPage(browser, body);
}

test('hover cards stay dark glass in both app themes', async () => {
    const page = await newGeometryPage(`
        <style>
            :root {
                --eclipse: oklch(21.03% 0.0059 285.89);
                --snow: oklch(99.11% 0 0);
            }
            ${defaultThemeCss}
            .hover-card__content {
                background: var(--overlay);
                color: var(--overlay-foreground);
            }
        </style>
        <div class="light" id="light">
            <div class="hover-card__content haus-hover-card dark">
                <div class="haus-hover-card__identity">Channel</div>
                <div class="haus-hover-card__faces"><span class="avatar"></span></div>
            </div>
        </div>
        <div class="dark" data-theme="dark" id="dark">
            <div class="hover-card__content haus-hover-card dark">
                <div class="haus-hover-card__identity">Skill</div>
                <div class="haus-hover-card__faces"><span class="avatar"></span></div>
            </div>
        </div>
    `);

    const appearances = await page.evaluate(() => {
        const getAppearance = (id: string) => {
            const card = document.querySelector(`#${id} .hover-card__content`);
            if (!(card instanceof HTMLElement)) {
                throw new Error(`Missing contrast hover-card target ${id}.`);
            }

            const style = getComputedStyle(card);
            const identity = card.querySelector('.haus-hover-card__identity');
            const faces = card.querySelector('.haus-hover-card__faces');
            const mark = card.querySelector('.haus-hover-card__faces .avatar');
            const cardBounds = card.getBoundingClientRect();
            const identityBounds = identity?.getBoundingClientRect();
            const facesBounds = faces?.getBoundingClientRect();
            return {
                backgroundColor: style.backgroundColor,
                color: style.color,
                colorScheme: style.colorScheme,
                facesInset: facesBounds === undefined ? null : facesBounds.left - cardBounds.left,
                identityInset:
                    identityBounds === undefined ? null : identityBounds.left - cardBounds.left,
                markSeparator: mark === null ? null : getComputedStyle(mark).boxShadow,
                padding: style.padding,
            };
        };

        return {
            dark: getAppearance('dark'),
            light: getAppearance('light'),
        };
    });

    expect(appearances.dark).toEqual(appearances.light);
    expect(appearances.light).toEqual({
        backgroundColor: 'oklab(0.2103 0.00161537 -0.00567456 / 0.88)',
        color: 'oklch(0.9911 0 0)',
        colorScheme: 'dark',
        facesInset: 10.25,
        identityInset: 10.25,
        markSeparator: 'oklch(0.2103 0.0059 285.89) 0px 0px 0px 2px',
        padding: '11.25px',
    });

    await page.close();
});

test('channel reference labels use the configured channel color', async () => {
    const markup = renderToStaticMarkup(
        <ReferenceChip
            id="chat://cht_product"
            kind="chat"
            label="product"
            metadata={{ chatColor: 'violet', chatIcon: 'RocketIcon' }}
            preview
        />
    );
    const page = await newGeometryPage(`
        <style>
            ${referenceChipCss}
            ${defaultThemeCss}
        </style>
        <div class="light" id="light">${markup}</div>
        <div class="dark" data-theme="dark" id="dark">${markup}</div>
    `);

    const colors = await page.evaluate(() => {
        const getChipColor = (id: string) => {
            const chip = document.querySelector(`#${id} [data-slot="chip"]`);

            if (!(chip instanceof HTMLElement)) {
                throw new Error(`Missing channel color target ${id}.`);
            }

            return getComputedStyle(chip).color;
        };

        return {
            dark: getChipColor('dark'),
            light: getChipColor('light'),
        };
    });

    expect(colors).toEqual({
        dark: 'rgb(167, 139, 250)',
        light: 'rgb(124, 58, 237)',
    });

    await page.close();
});

test('work disclosure anchoring keeps the header pinned while content expands below it', async () => {
    const page = await newGeometryPage(`
        <style>
            ${baseTextCss}

            .scroll-case {
                height: 220px;
                margin: 24px;
                overflow-y: auto;
                border: 1px solid #ddd;
            }

            .spacer-before {
                height: 260px;
            }

            .spacer-after {
                height: 520px;
            }

            .work-header {
                height: 32px;
                display: flex;
                align-items: center;
                padding: 0 12px;
                background: #f5f5f5;
            }

            .work-panel {
                height: 0;
                overflow: hidden;
                background: #fafafa;
            }
        </style>
        <div class="scroll-case" id="scroll-case">
            <div class="spacer-before"></div>
            <button class="work-header" id="work-header" type="button">Read 2 files</button>
            <div class="work-panel" id="work-panel"></div>
            <div class="spacer-after"></div>
        </div>
    `);

    const metrics = await page.evaluate(() => {
        const viewport = document.getElementById('scroll-case');
        const header = document.getElementById('work-header');
        const panel = document.getElementById('work-panel');

        if (
            !(
                viewport instanceof HTMLElement &&
                header instanceof HTMLElement &&
                panel instanceof HTMLElement
            )
        ) {
            throw new Error('Missing work disclosure geometry target.');
        }

        viewport.scrollTop = header.offsetTop - 92;

        const beforeHeaderRect = header.getBoundingClientRect();
        const capturedTop = beforeHeaderRect.top;
        panel.style.height = '220px';

        viewport.scrollTop += 220;
        const yankedTop = header.getBoundingClientRect().top;

        const delta = header.getBoundingClientRect().top - capturedTop;
        viewport.scrollTop += delta;

        const afterHeaderRect = header.getBoundingClientRect();
        const afterPanelRect = panel.getBoundingClientRect();

        return {
            afterHeaderBottom: afterHeaderRect.bottom,
            afterHeaderTop: afterHeaderRect.top,
            afterPanelHeight: afterPanelRect.height,
            afterPanelTop: afterPanelRect.top,
            beforeHeaderTop: beforeHeaderRect.top,
            yankedTop,
        };
    });

    expect(metrics.yankedTop).toBeLessThan(metrics.beforeHeaderTop - 160);
    expect(Math.abs(metrics.afterHeaderTop - metrics.beforeHeaderTop)).toBeLessThanOrEqual(0.5);
    expect(metrics.afterPanelHeight).toBe(220);
    expect(metrics.afterPanelTop).toBeGreaterThanOrEqual(metrics.afterHeaderBottom - 0.5);

    await page.close();
});

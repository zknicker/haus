import { afterAll, beforeAll, expect, test } from 'bun:test';
import { type Browser, chromium } from '@playwright/test';
import { renderToStaticMarkup } from 'react-dom/server';
import {
    defaultThemeCss,
    createGeometryPage,
    readVisibleUnderlinePixels,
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

test('reference labels align with surrounding text for activated and inert chips', async () => {
    const inert = renderToStaticMarkup(
        <ReferenceChip
            id="agent://agt_blippy"
            kind="agent"
            label="orbit"
            metadata={{ agentAvatarUrl: '/blippy.png' }}
            preview
        />
    );
    const activated = renderToStaticMarkup(
        <ReferenceChip
            id="agent://agt_blippy"
            kind="agent"
            label="orbit"
            metadata={{ agentAvatarUrl: '/blippy.png' }}
            onActivate={() => undefined}
            preview
        />
    );
    const page = await newGeometryPage(`
        <style>
            ${referenceChipCss}
            ${defaultThemeCss}
        </style>
        <p class="reference-line" id="inert">Before ${inert} after</p>
        <p class="reference-line" id="activated">Before ${activated} after</p>
    `);

    const metrics = await page.evaluate(() => {
        const readMetrics = (id: string) => {
            const line = document.getElementById(id);
            const chip = line?.querySelector('[data-slot="chip"]');
            const label = chip?.querySelector('[data-slot="chip-label"]');
            const mark = chip?.querySelector('.avatar');

            if (
                !(
                    line instanceof HTMLElement &&
                    chip instanceof HTMLElement &&
                    label instanceof HTMLElement &&
                    mark instanceof HTMLElement
                )
            ) {
                throw new Error(`Missing reference geometry target ${id}.`);
            }

            const referenceNode =
                chip.closest('[data-slot="tooltip-trigger"]') ??
                (chip.parentElement instanceof HTMLButtonElement ? chip.parentElement : chip);
            const adjacentText = referenceNode.nextSibling;

            if (!(adjacentText instanceof Text)) {
                throw new Error(`Missing adjacent reference text for ${id}.`);
            }

            const lineRect = line.getBoundingClientRect();
            const chipRect = chip.getBoundingClientRect();
            const chipStyle = getComputedStyle(chip);
            const labelStyle = getComputedStyle(label);
            const referenceStyle = getComputedStyle(referenceNode);
            const labelRange = document.createRange();
            labelRange.selectNodeContents(label);
            const adjacentRange = document.createRange();
            const adjacentWordStart = adjacentText.data.indexOf('after');
            adjacentRange.setStart(adjacentText, adjacentWordStart);
            adjacentRange.setEnd(adjacentText, adjacentWordStart + 'after'.length);
            const adjacentTextRect = adjacentRange.getBoundingClientRect();
            const labelTextRect = labelRange.getBoundingClientRect();

            return {
                adjacentTextTop: adjacentTextRect.top - lineRect.top,
                chipFontSize: chipStyle.fontSize,
                chipHeight: chipRect.height,
                chipLineHeight: chipStyle.lineHeight,
                chipPaddingEnd: chipStyle.paddingInlineEnd,
                chipPaddingStart: chipStyle.paddingInlineStart,
                chipTop: chipRect.top - lineRect.top,
                gap: chipStyle.gap,
                labelBackgroundImage: labelStyle.backgroundImage,
                labelBackgroundSize: labelStyle.backgroundSize,
                labelTextOffset: labelTextRect.top - adjacentTextRect.top,
                labelTextTop: labelTextRect.top - lineRect.top,
                labelFontWeight: labelStyle.fontWeight,
                labelPaddingBottom: labelStyle.paddingBottom,
                labelTransform: labelStyle.transform,
                lineHeight: lineRect.height,
                markHeight: mark.getBoundingClientRect().height,
                markTextOffset: mark.getBoundingClientRect().top - adjacentTextRect.top,
                referenceVerticalAlign: referenceStyle.verticalAlign,
            };
        };

        return {
            activated: readMetrics('activated'),
            inert: readMetrics('inert'),
        };
    });
    const underlinePixels = await readVisibleUnderlinePixels(page);

    expect(metrics.activated.chipHeight).toBe(metrics.inert.chipHeight);
    expect(metrics.activated.lineHeight).toBe(metrics.inert.lineHeight);
    expect(Math.abs(metrics.activated.chipTop - metrics.inert.chipTop)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(metrics.activated.labelTextOffset)).toBeLessThanOrEqual(2.25);
    expect(Math.abs(metrics.inert.labelTextOffset)).toBeLessThanOrEqual(2.25);
    expect(Math.abs(metrics.activated.markTextOffset)).toBeLessThanOrEqual(2.75);
    expect(Math.abs(metrics.inert.markTextOffset)).toBeLessThanOrEqual(2.75);
    expect(metrics.inert.lineHeight).toBeLessThanOrEqual(27);
    expect(metrics.inert).toMatchObject({
        chipFontSize: '15px',
        chipHeight: 18,
        chipLineHeight: '15px',
        chipPaddingEnd: '0px',
        chipPaddingStart: '0px',
        gap: '3.75px',
        labelBackgroundSize: '3.6px 1.8px',
        labelFontWeight: '700',
        labelPaddingBottom: '3px',
        labelTransform: 'none',
        markHeight: 18,
        referenceVerticalAlign: 'baseline',
    });
    expect(metrics.inert.labelBackgroundImage).not.toBe('none');
    expect(underlinePixels.visibleInkPixels).toBeGreaterThan(12);

    await page.close();
});

test('cursor hover cards track and exit without motion', async () => {
    const page = await newGeometryPage(`
        <style>${defaultThemeCss}</style>
        <div
            class="hover-card__content cursor-hover-card"
            data-exiting="true"
            id="hover-card"
            style="--cursor-hover-x: 12px; --cursor-hover-y: -4px"
        ></div>
    `);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    const motion = await page.evaluate(() => {
        const card = document.getElementById('hover-card');

        if (!(card instanceof HTMLElement)) {
            throw new Error('Missing cursor hover-card target.');
        }

        const style = getComputedStyle(card);
        return {
            animationName: style.animationName,
            transitionDuration: style.transitionDuration,
            transitionProperty: style.transitionProperty,
            translate: style.translate,
        };
    });

    expect(motion).toEqual({
        animationName: 'none',
        transitionDuration: '0s',
        transitionProperty: 'none',
        translate: '12px -4px',
    });

    await page.close();
});

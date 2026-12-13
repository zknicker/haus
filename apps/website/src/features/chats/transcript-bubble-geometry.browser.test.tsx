import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { type Browser, chromium } from '@playwright/test';
import { renderToStaticMarkup } from 'react-dom/server';
import { TranscriptMessageBlock } from './chat-transcript-message-block.tsx';
import { TurnActionsSlotProvider } from './turn-action-island.tsx';
import { TurnAvatarSlotProvider } from './turn-avatar-slot.tsx';

const chatCss = readFileSync(new URL('./chat.css', import.meta.url), 'utf8');
const longText = 'A long reply that runs well past the bubble measure. '.repeat(12);
const wideLine =
    'Reminders on the weekly digest fired twice this morning, can someone take it? '.repeat(2);

let browser: Browser;

beforeAll(async () => {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});

afterAll(async () => {
    await browser.close();
});

test('bubbles hug short text on their side and cap long text at the measure', async () => {
    const metrics = await measure(800, [
        block('agent-short', 'assistant', 'Done.'),
        block('agent-long', 'assistant', longText),
        block('user-short', 'user', 'Thanks!'),
        block('user-long', 'user', longText),
    ]);

    expect(metrics['agent-short']?.bubble.left).toBe(0);
    expect(metrics['agent-short']?.bubble.width).toBeLessThan(100);
    expect(metrics['user-short']?.bubble.right).toBe(800);
    expect(metrics['user-short']?.bubble.width).toBeLessThan(100);
    expect(metrics['agent-long']?.bubble.width).toBe(600);
    expect(metrics['user-long']?.bubble.width).toBe(600);
    expect(metrics['user-long']?.bubble.right).toBe(800);
});

test('the hover pill keeps clear of the bubble text, short or long, either side', async () => {
    const metrics = await measure(800, [
        block('agent-short', 'assistant', 'Taking it.', true),
        block('agent-long', 'assistant', wideLine, true),
        block('user-short', 'user', 'Yes.', true),
        block('user-long', 'user', wideLine, true),
    ]);

    for (const id of ['agent-short', 'agent-long', 'user-short', 'user-long']) {
        const box = metrics[id];

        expect(`${id} ${String(intersects(box?.island, box?.text))}`).toBe(`${id} false`);
    }
});

test('the pill sits just above the bubble corner without touching the bubble', async () => {
    const metrics = await measure(800, [
        block('agent', 'assistant', wideLine, true),
        block('user', 'user', 'Yes.', true),
    ]);

    for (const id of ['agent', 'user']) {
        expect(metrics[id]?.island?.bottom).toBe((metrics[id]?.bubble.top ?? 0) - 4);
        expect(metrics[id]?.island?.right).toBe(metrics[id]?.bubble.right);
    }
});

test('the avatar centres on the first line of its bubble, one line or many', async () => {
    const metrics = await measure(800, [
        block('single', 'assistant', 'Taking it.'),
        block('multi', 'assistant', longText),
    ]);
    const single = metrics.single;
    const multi = metrics.multi;
    const centre = (box: { bottom: number; top: number } | null | undefined) =>
        box ? (box.top + box.bottom) / 2 : Number.NaN;

    expect(centre(single?.avatar)).toBe(centre(single?.bubble));
    expect(multi?.bubble.bottom ?? 0).toBeGreaterThan((multi?.bubble.top ?? 0) + 60);
    expect(
        Math.abs(centre(multi?.avatar) - ((multi?.bubble.top ?? 0) + 9 + 10))
    ).toBeLessThanOrEqual(1);
});

function intersects(
    a: { bottom: number; left: number; right: number; top: number } | null | undefined,
    b: { bottom: number; left: number; right: number; top: number } | null | undefined
) {
    if (!(a && b)) {
        throw new Error('missing box');
    }

    return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
}

function block(id: string, from: 'assistant' | 'user', text: string, withActions = false) {
    const markup = renderToStaticMarkup(
        <TurnActionsSlotProvider
            anchorMessageId={withActions ? id : null}
            island={
                <div className="island" data-turn-actions="" style={{ height: 28, width: 220 }} />
            }
        >
            <TurnAvatarSlotProvider
                avatar={
                    <span className="avatar" style={{ display: 'block', height: 30, width: 30 }} />
                }
                messageId={from === 'assistant' ? id : null}
            >
                <TranscriptMessageBlock from={from} messageId={id}>
                    {text}
                </TranscriptMessageBlock>
            </TurnAvatarSlotProvider>
        </TurnActionsSlotProvider>
    );

    return `<div class="case" id="${id}">${markup}</div>`;
}

async function measure(width: number, cases: string[]) {
    const page = await browser.newPage({ viewport: { height: 900, width: 1200 } });

    await page.setContent(`<!doctype html><html><head><style>
        ${chatCss}
        body { margin: 0; padding-top: 60px; font: 14px/20px sans-serif; }
        :root {
            --spacing: 4px;
            --transcript-bubble-max-width: min(42rem, 75%);
            --transcript-bubble-padding-block: 9px;
            --transcript-bubble-line-height: 20px;
            --transcript-rail: 42px;
        }
        .case { width: ${String(width)}px; display: flex; flex-direction: column; margin-bottom: 60px; }
        .transcript-bubble { padding: 9px 14px; }
    </style></head><body>${cases.join('')}</body></html>`);

    const metrics = await page.evaluate(() => {
        const box = (element: Element | null | undefined) => {
            if (!element) {
                return null;
            }
            const rect = element.getBoundingClientRect();
            const root = element.closest('.case')?.getBoundingClientRect();
            const left = Math.round(rect.left - (root?.left ?? 0));
            const top = Math.round(rect.top - (root?.top ?? 0));
            return {
                bottom: top + Math.round(rect.height),
                left,
                right: left + Math.round(rect.width),
                top,
                width: Math.round(rect.width),
            };
        };

        return Object.fromEntries(
            [...document.querySelectorAll('.case')].map((element) => [
                element.id,
                {
                    bubble: box(element.querySelector('.transcript-bubble')) ?? {
                        bottom: -1,
                        left: -1,
                        right: -1,
                        top: -1,
                        width: -1,
                    },
                    avatar: box(element.querySelector('.avatar')),
                    island: box(element.querySelector('.island')),
                    text: box(element.querySelector('.chat-message__content')),
                },
            ])
        );
    });

    await page.close();

    return metrics;
}

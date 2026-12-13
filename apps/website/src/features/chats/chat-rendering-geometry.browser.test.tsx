import { afterAll, beforeAll, expect, test } from 'bun:test';
import { type Browser, chromium } from '@playwright/test';
import { ChatMarkdownText } from './chat-markdown-text.tsx';
import {
    appointmentText,
    renderChatMarkup,
    createGeometryPage,
    baseTextCss,
    chatMessageCss,
    assistantMessage,
} from './chat-rendering-geometry-support.fixture.tsx';
import { TranscriptMessageBlock } from './chat-transcript-message-block.tsx';
import { ChatTranscriptMessageContent } from './chat-transcript-message.tsx';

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

test('streaming word lift changes paint position without changing line layout', async () => {
    const page = await newGeometryPage(`
        <style>
            ${baseTextCss}

            @keyframes chat-streaming-text-unit-in {
                from {
                    opacity: 0;
                    transform: translateY(0.45em);
                    filter: blur(1px);
                }
                to {
                    opacity: 1;
                    transform: translateY(0);
                    filter: blur(0);
                }
            }

            .chat-streaming-text-unit {
                display: inline-block;
                line-height: inherit;
                vertical-align: baseline;
                animation: chat-streaming-text-unit-in 720ms cubic-bezier(0.16, 1, 0.3, 1) both paused;
            }
        </style>
        <div class="case" id="plain">
            <span class="target">Dental</span>
        </div>
        <div class="case" id="streaming">
            <span class="target chat-streaming-text-unit">Dental</span>
        </div>
    `);

    const metrics = await page.evaluate(() => {
        const readMetrics = (id: string) => {
            const root = document.getElementById(id);
            const target = root?.querySelector('.target');

            if (!(root instanceof HTMLElement && target instanceof HTMLElement)) {
                throw new Error(`Missing geometry target ${id}.`);
            }

            const rootRect = root.getBoundingClientRect();
            const targetRect = target.getBoundingClientRect();

            return {
                boxHeight: rootRect.height,
                offsetTop: targetRect.top - rootRect.top,
            };
        };

        return {
            plain: readMetrics('plain'),
            streaming: readMetrics('streaming'),
        };
    });

    expect(metrics.streaming.boxHeight).toBe(metrics.plain.boxHeight);
    expect(metrics.streaming.offsetTop - metrics.plain.offsetTop).toBeGreaterThan(3);

    await page.close();
});

test('active and durable assistant reply wrappers keep the same text geometry', async () => {
    const liveMarkup = renderChatMarkup(
        <TranscriptMessageBlock from="assistant">
            <ChatMarkdownText content={appointmentText} />
        </TranscriptMessageBlock>
    );
    const durableMarkup = renderChatMarkup(
        <TranscriptMessageBlock from="assistant">
            <ChatTranscriptMessageContent message={assistantMessage(appointmentText)} />
        </TranscriptMessageBlock>
    );
    const page = await newGeometryPage(`
        <style>
            ${chatMessageCss}
        </style>
        <div class="reply-case" id="live">${liveMarkup}</div>
        <div class="reply-case" id="durable">${durableMarkup}</div>
    `);

    const metrics = await page.evaluate(() => {
        const readMetrics = (id: string) => {
            const root = document.getElementById(id);
            const body = root?.querySelector('[data-slot="chat-message-content"]');
            const textRoot = body?.querySelector('[data-selectable-text]') ?? body;

            if (
                !(
                    root instanceof HTMLElement &&
                    body instanceof HTMLElement &&
                    textRoot instanceof Node
                )
            ) {
                throw new Error(`Missing reply geometry target ${id}.`);
            }

            const rootRect = root.getBoundingClientRect();
            const range = document.createRange();
            range.selectNodeContents(textRoot);

            const bodyRect = body.getBoundingClientRect();
            const textRect = Array.from(range.getClientRects()).find((rect) => rect.width > 0);

            if (!textRect) {
                throw new Error(`Missing text rect ${id}.`);
            }

            return {
                bodyTop: bodyRect.top - rootRect.top,
                bodyHeight: bodyRect.height,
                rootHeight: rootRect.height,
                textTop: textRect.top - bodyRect.top,
            };
        };

        return {
            durable: readMetrics('durable'),
            live: readMetrics('live'),
        };
    });

    expect(Math.abs(metrics.durable.bodyTop - metrics.live.bodyTop)).toBeLessThanOrEqual(0.5);
    expect(metrics.durable.bodyHeight).toBe(metrics.live.bodyHeight);
    expect(Math.abs(metrics.durable.rootHeight - metrics.live.rootHeight)).toBeLessThanOrEqual(0.5);
    expect(Math.abs(metrics.durable.textTop - metrics.live.textTop)).toBeLessThanOrEqual(0.5);

    await page.close();
});

import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import { type Browser, chromium } from '@playwright/test';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { AssistantReplyBody } from './assistant-reply-body.tsx';
import type { TranscriptMessage } from './chat-transcript-message.tsx';
import {
    type TranscriptRenderContextValue,
    TranscriptRenderProvider,
} from './chat-transcript-render-context.tsx';

const proCss = readFileSync(
    new URL('../../../node_modules/@heroui-pro/react/dist/css/index.css', import.meta.url),
    'utf8'
);
const themeCss = readFileSync(new URL('../../styles/default-theme.css', import.meta.url), 'utf8');
const chatCss = readFileSync(new URL('./chat.css', import.meta.url), 'utf8');
const pages = new Map<string, string>();
// Chrome 158 crashes on a sandboxed srcdoc iframe in an about:blank page, so pages load from a real origin.
const origin = Bun.serve({
    fetch: (request) =>
        new Response(pages.get(new URL(request.url).pathname) ?? '', {
            headers: { 'content-type': 'text/html' },
        }),
    hostname: '127.0.0.1',
    port: 0,
});
let browser: Browser;

beforeAll(async () => {
    browser = await chromium.launch({ channel: 'chrome', headless: true });
});
afterAll(async () => {
    await browser.close();
    await origin.stop();
});

for (const list of ['- One\n- Two', '1. One\n2. Two']) {
    test(`Markdown preserves paragraph and list spacing: ${list[0]}`, async () => {
        const page = await renderReply(
            `First paragraph.\n\nSecond paragraph.\n\n${list}\n\nFinal sentence.`
        );
        const metrics = await page.evaluate(() => {
            const blocks = [...document.querySelectorAll('.markdown__block:not(:empty)')];
            return blocks.map((block, index) => {
                const next = blocks[index + 1];
                const child = block.lastElementChild;
                if (!child) {
                    throw new Error('Missing Markdown block content.');
                }
                return next
                    ? next.getBoundingClientRect().top - child.getBoundingClientRect().bottom
                    : Number.parseFloat(getComputedStyle(child).marginBottom);
            });
        });
        expect(metrics).toEqual([8, 8, 8, 0]);
        await page.close();
    });
}

for (const content of [
    '1. **First** item\n2. **Second** item',
    '1. **First** item\n\n2. **Second** item',
    '- **First** item\n\n- **Second** item',
    '1. **First** item\n   - **Nested** item\n   - **Another** item\n2. **Second** item',
    '1. **First** item\n\n   Another paragraph.\n\n   - **Nested** item\n\n2. **Second** item',
]) {
    test(`list markers share the first text line: ${JSON.stringify(content)}`, async () => {
        const page = await renderReply(content);
        const metrics = await page.locator('.markdown li').evaluateAll((items) =>
            items.map((item) => {
                const text = item.querySelector('strong');
                const list = item.parentElement;
                if (!(text && list)) {
                    throw new Error('Missing list text or parent.');
                }
                return {
                    textOffset: text.getBoundingClientRect().top - item.getBoundingClientRect().top,
                    lineHeight: Number.parseFloat(getComputedStyle(item).lineHeight),
                    indent: item.getBoundingClientRect().left - list.getBoundingClientRect().left,
                };
            })
        );
        expect(metrics.length).toBe([...content.matchAll(/\*\*/gu)].length / 2);
        for (const metric of metrics) {
            expect(metric.textOffset).toBeLessThan(metric.lineHeight / 2);
            expect(metric.indent).toBeGreaterThanOrEqual(20);
        }
        await page.close();
    });
}

test('visuals retain their authored position and paragraph-sized gaps on both sides', async () => {
    const page = await renderReply(
        'Before chart.\n\n```visual First chart\n<p>Chart one</p>\n```\n\nAfter chart.\n\n```visual Second chart\n<p>Chart two</p>\n```'
    );
    const metrics = await page.evaluate(() => {
        const segments = [...document.querySelectorAll('.chat-reply-segments > *')];
        return segments.map((segment, index) => ({
            label: segment.querySelector('iframe')?.title ?? segment.textContent,
            gap:
                index === 0
                    ? 0
                    : segment.getBoundingClientRect().top -
                      (segments[index - 1]?.getBoundingClientRect().bottom ?? 0),
        }));
    });
    expect(metrics).toEqual([
        { label: 'Before chart.', gap: 0 },
        { label: 'First chart', gap: 8 },
        { label: 'After chart.', gap: 8 },
        { label: 'Second chart', gap: 8 },
    ]);
    await page.close();
});

for (const content of [
    '```visual Only chart\n<p>Chart</p>\n```',
    'Intro.\n\n```visual Chart\n<p>Chart</p>\n```\n\nConclusion.',
    '```visual First\n<p>One</p>\n```\n\n```visual Second\n<p>Two</p>\n```',
]) {
    test(`attachments render once after all prose and visuals: ${content.slice(0, 25)}`, async () => {
        const page = await renderReply(content, <span>report.txt</span>);
        expect(await page.locator('.chat-message__media').count()).toBe(1);
        expect(await page.locator('.chat-message__media').textContent()).toContain('report.txt');
        expect(
            await page.evaluate(() => {
                const media = document.querySelector('.chat-message__media');
                const body = document.querySelector('.chat-reply-segments');
                return media && body
                    ? body.compareDocumentPosition(media) & Node.DOCUMENT_POSITION_FOLLOWING
                    : 0;
            })
        ).toBeTruthy();
        expect(await page.locator('.chat-reply-segments > *').count()).toBe(
            content.startsWith('Intro.') ? 3 : content.includes('Second') ? 2 : 1
        );
        await page.close();
    });
}

/**
 * The bytes a real eval run produced: the model glued the opener to the end of
 * its last sentence. The reply has to read as prose, chart, prose — not as the
 * chart's markup pasted into the transcript.
 */
test('a fence glued to the end of a sentence renders as a chart, not as markup', async () => {
    const page = await renderReply(
        'Monday closed at $750.```visual Sales through Sep 14\n<p>Chart</p>\n```\n\nMCP is up.'
    );
    const segments = page.locator('.chat-reply-segments > *');

    expect(await segments.count()).toBe(3);
    expect(await segments.nth(0).textContent()).toBe('Monday closed at $750.');
    expect(await page.locator('iframe').getAttribute('title')).toBe('Sales through Sep 14');
    expect(await segments.nth(2).textContent()).toBe('MCP is up.');
    expect(await page.locator('.chat-reply-segments').textContent()).not.toContain('<p>Chart</p>');
    await page.close();
});

test('an open streaming visual renders after its introduction without exposing its fence', async () => {
    const page = await renderReply('Introduction.\n\n```visual In progress\n<p>Partial');
    expect(await page.locator('iframe').getAttribute('title')).toBe('In progress');
    expect(await page.locator('.chat-reply-segments > :first-child').textContent()).toBe(
        'Introduction.'
    );
    expect(await page.locator('.chat-reply-segments').textContent()).not.toContain('```visual');
    await page.close();
});

test('an empty failed message retains its error presentation', () => {
    const markup = renderToStaticMarkup(
        <AssistantReplyBody
            message={{
                content: '',
                id: 'failed-message',
                sender: 'Juniper',
                senderType: 'agent',
                hausAgentId: 'juniper',
                sourceSessionId: null,
                sourceSessionKey: 'agent:juniper',
                timestamp: '2026-09-14T18:05:00Z',
                metadata: { stopReason: 'error' },
            }}
        />
    );
    expect(markup).toContain('Error - session ended unexpectedly');
});

async function renderReply(content: string, attachments?: ReactNode) {
    const message: TranscriptMessage = {
        content,
        id: 'message-spacing',
        hausAgentId: 'juniper',
        sender: 'Juniper',
        senderType: 'agent',
        sourceSessionId: null,
        sourceSessionKey: 'agent:juniper',
        timestamp: '2026-09-14T18:05:00Z',
    };
    // The surface owns attachments; a minimal context stands in for it.
    const context = {
        renderMessageAttachments: () => attachments ?? null,
    } as unknown as TranscriptRenderContextValue;
    const markup = renderToStaticMarkup(
        <TranscriptRenderProvider value={context}>
            <AssistantReplyBody message={message} />
        </TranscriptRenderProvider>
    );
    const page = await browser.newPage();
    const path = `/${pages.size}`;
    pages.set(
        path,
        `<style>
        @layer theme, base, components, utilities;
        @layer base { * { margin: 0; box-sizing: border-box; } }
        ${proCss}
        ${themeCss}
        ${chatCss}
        :root { --spacing: 4px; }
    </style>${markup}`
    );
    await page.goto(new URL(path, origin.url).href);
    return page;
}

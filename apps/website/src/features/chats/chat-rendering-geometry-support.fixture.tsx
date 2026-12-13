import { readFileSync } from 'node:fs';
import type { Browser, Page } from '@playwright/test';
import type { ReactNode } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { TranscriptMessage } from './chat-transcript-message.tsx';

export const appointmentText =
    'Your next dentist appointment is Dental Cleaning on Monday, September 28, 2026 at 10:00 AM EDT, at Meridian Dental, NYC. 🫡';

export const defaultThemeCss = readFileSync(
    new URL('../../styles/default-theme.css', import.meta.url),
    'utf8'
);

export function renderChatMarkup(node: ReactNode) {
    return renderToStaticMarkup(node);
}

export async function createGeometryPage(browser: Browser, body: string) {
    const page = await browser.newPage({
        deviceScaleFactor: 2,
        viewport: { height: 360, width: 1200 },
    });

    await page.setContent(`<!doctype html><html><body>${body}</body></html>`);

    return page;
}

export async function readVisibleUnderlinePixels(page: Page) {
    const screenshot = await page
        .locator('#inert [data-slot="chip-label"]')
        .screenshot({ animations: 'disabled' });
    const source = `data:image/png;base64,${screenshot.toString('base64')}`;

    return page.evaluate(async (imageSource) => {
        const image = new Image();
        image.src = imageSource;
        await image.decode();

        const canvas = document.createElement('canvas');
        canvas.width = image.width;
        canvas.height = image.height;
        const context = canvas.getContext('2d');

        if (!context) {
            throw new Error('Missing pixel inspection context.');
        }

        context.drawImage(image, 0, 0);
        const pixels = context.getImageData(0, 0, image.width, image.height).data;
        const firstUnderlineRow = Math.max(0, image.height - 6);
        let visibleInkPixels = 0;

        for (let y = firstUnderlineRow; y < image.height; y += 1) {
            for (let x = 0; x < image.width; x += 1) {
                const offset = (y * image.width + x) * 4;
                const red = pixels[offset] ?? 255;
                const green = pixels[offset + 1] ?? 255;
                const blue = pixels[offset + 2] ?? 255;
                const alpha = pixels[offset + 3] ?? 0;
                const brightness = (red + green + blue) / 3;

                if (alpha > 128 && brightness < 200) {
                    visibleInkPixels += 1;
                }
            }
        }

        return {
            height: image.height,
            visibleInkPixels,
            width: image.width,
        };
    }, source);
}

export const baseTextCss = `
    body {
        margin: 0;
        font-family: ui-sans-serif, system-ui, sans-serif;
        font-size: 14px;
    }

    .case {
        min-height: 20px;
        margin: 40px;
        color: #111;
        font-size: 14px;
        line-height: 1.5;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
    }
`;

export const chatMessageCss = `
    ${baseTextCss}

    p {
        margin: 0;
    }

    .reply-case {
        margin: 40px;
    }

    .group {
        display: flex;
        flex-direction: column;
        align-items: flex-start;
        min-width: 0;
        max-width: 100%;
        gap: 6px;
        font-size: 14px;
        line-height: 1.5;
    }

    .max-w-full {
        max-width: 100%;
    }

    .whitespace-pre-wrap {
        white-space: pre-wrap;
    }

    .break-words {
        word-break: normal;
        overflow-wrap: anywhere;
    }

    .text-sm {
        font-size: 14px;
        line-height: 1.5;
    }

    /* Mirrors the stock chat-message__content type scale. */
    .chat-message__content {
        font-size: 14px;
        line-height: 1.5;
    }
`;

export const referenceChipCss = `
    * {
        box-sizing: border-box;
    }

    body {
        margin: 0;
        font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }

    button {
        margin: 0;
        border: 0;
        padding: 0;
        color: inherit;
        font: inherit;
        background: transparent;
    }

    .reference-line {
        margin: 24px;
        font-size: 15px;
        line-height: 1.625;
    }

    .inline-flex {
        display: inline-flex;
    }

    .align-middle {
        vertical-align: middle;
    }

    @layer components {
        .chip {
            display: inline-flex;
            width: fit-content;
            align-items: center;
            gap: 2px;
            padding: 1.25px 7.5px;
            --chip-fg: currentColor;
            color: var(--chip-fg);
            font-size: 13px;
            line-height: 20px;
        }

        .chip--default {
            --chip-fg: var(--default-foreground);
        }

        .chip__label {
            padding-inline: 1.875px;
        }
    }

    .avatar {
        display: inline-flex;
        flex-shrink: 0;
    }
`;

export function assistantMessage(content: string) {
    return {
        content,
        id: 'msg_assistant_geometry',
        metadata: { runtime: { runId: 'run_geometry' } },
        sender: 'Agent',
        senderType: 'agent',
        sourceSessionId: null,
        sourceSessionKey: 'agent:main:haus:channel:geometry',
        hausAgentId: 'agt_main',
        timestamp: '2026-06-18T20:35:17.000Z',
    } satisfies TranscriptMessage;
}

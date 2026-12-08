import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import { type ComponentType, createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import type { HausMarkProps } from '../src/components/haus-ghost-mark.tsx';
import { HausGhost } from '../src/components/haus-ghost.tsx';
import { HausPumpkin } from '../src/components/haus-pumpkin.tsx';
import { HausSantaGhost } from '../src/components/haus-santa-ghost.tsx';
import { faviconDir } from '../src/hooks/shell/use-theme-app-icon.ts';
import type { AppIcon } from '../src/lib/color-themes.ts';

export const PNG_TARGETS: readonly { name: string; size: number }[] = [
    { name: 'favicon-32.png', size: 32 },
    { name: 'favicon-192.png', size: 192 },
    { name: 'apple-touch-icon.png', size: 180 },
];

const FAVICON_MARKS: Readonly<Record<AppIcon, ComponentType<HausMarkProps>>> = {
    ghost: HausGhost,
    pumpkin: HausPumpkin,
    santa: HausSantaGhost,
};

export async function renderFavicon({
    icon = 'ghost',
    outDir = DEFAULT_OUT_DIR,
}: {
    icon?: AppIcon;
    outDir?: string;
} = {}): Promise<readonly string[]> {
    const mark = markMarkup(FAVICON_MARKS[icon]);
    const sheets = await Promise.all(MARK_CSS_PATHS.map((file) => readFile(file, 'utf8')));
    const css = staticMarkCss(sheets.join('\n'), mark);
    const setDir = path.join(outDir, faviconDir(icon));
    const browser = await chromium.launch();

    try {
        const page = await browser.newPage({ viewport: { height: 512, width: 512 } });
        const svg = faviconSvg(mark, css, await measureBody(page, mark, css));
        await mkdir(setDir, { recursive: true });

        const written = [path.join(setDir, 'favicon.svg')];
        await writeFile(written[0] as string, svg);

        for (const target of PNG_TARGETS) {
            const file = path.join(setDir, target.name);
            await writeFile(file, await rasterize(page, svg, target.size));
            written.push(file);
        }

        return written;
    } finally {
        await browser.close();
    }
}

function markMarkup(Mark: ComponentType<HausMarkProps>): Markup {
    const markup = renderToStaticMarkup(createElement(Mark, { fill: 'iridescent' }));
    const rootClass = markup.match(/^<svg[^>]*\bclass="([^"]*)"/)?.[1];
    if (!rootClass) {
        throw new Error('The mark rendered without a root class.');
    }
    const body = markup.replace(/^<svg[^>]*>/, '').replace(/<\/svg>$/, '');

    return { body: body.replaceAll(/(haus-ghost-[a-z-]+?)-_R_[^"')]*_/g, '$1-fav'), rootClass };
}

function faviconSvg(mark: Markup, css: string, body: Box): string {
    const pad = round(Math.max(body.width, body.height) * PAD_RATIO);
    const side = round(Math.max(body.width, body.height) + 2 * pad);
    const minX = round(body.x + body.width / 2 - side / 2);
    const minY = round(body.y + body.height / 2 - side / 2);

    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${minX} ${minY} ${side} ${side}" width="${side}" height="${side}" class="${mark.rootClass}" role="img">
<style>${css}</style>
${mark.body}
</svg>
`;
}

async function measureBody(page: Page, mark: Markup, css: string): Promise<Box> {
    await page.setContent(
        `<svg id="probe" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 192 204" class="${mark.rootClass}"><style>${css}</style>${mark.body}</svg>`
    );
    const box = await page.evaluate(() => {
        const corners = [
            ...document.querySelectorAll<SVGGraphicsElement>('.haus-ghost__edge'),
        ].flatMap((edge) => {
            const { height, width, x, y } = edge.getBBox();
            const piece = edge.closest<SVGGraphicsElement>('.haus-ghost__piece');
            const placement = piece?.transform.baseVal.consolidate()?.matrix ?? new DOMMatrix();
            return [new DOMPoint(x, y), new DOMPoint(x + width, y + height)].map((point) =>
                point.matrixTransform(placement)
            );
        });
        const xs = corners.map((point) => point.x);
        const ys = corners.map((point) => point.y);
        const left = Math.min(...xs);
        const top = Math.min(...ys);

        return {
            height: Math.max(...ys) - top,
            width: Math.max(...xs) - left,
            x: left,
            y: top,
        };
    });

    return { height: round(box.height), width: round(box.width), x: round(box.x), y: round(box.y) };
}

async function rasterize(page: Page, svg: string, size: number): Promise<Buffer> {
    await page.setViewportSize({ height: size, width: size });
    await page.setContent(
        `<style>html,body{margin:0;padding:0;background:transparent}svg{display:block}</style>${svg.replace(
            /width="[\d.]+" height="[\d.]+"/,
            `width="${size}" height="${size}"`
        )}`
    );

    return await page.locator('svg').screenshot({ omitBackground: true });
}

function staticMarkCss(source: string, mark: Markup): string {
    const drawn = drawnClasses(mark);
    const css = source.replaceAll(/\/\*[\s\S]*?\*\//g, '');
    const kept: string[] = [];
    let depth = 0;
    let start = 0;

    for (let index = 0; index < css.length; index += 1) {
        if (css[index] === '{') {
            depth += 1;
            continue;
        }
        if (css[index] !== '}') {
            continue;
        }
        depth -= 1;
        if (depth > 0) {
            continue;
        }
        const rule = css.slice(start, index + 1).trim();
        start = index + 1;
        const selector = rule.slice(0, rule.indexOf('{')).trim();
        if (selector && !SKIPPED_SELECTOR.test(selector) && selectsDrawn(selector, drawn)) {
            kept.push(collapse(rule));
        }
    }

    return `\n${kept.join('\n')}\n${collapse(FAVICON_THEME)}\n`;
}

function drawnClasses(mark: Markup): ReadonlySet<string> {
    const attributes = [
        mark.rootClass,
        ...[...mark.body.matchAll(/\bclass="([^"]*)"/g)].map((m) => m[1]),
    ];

    return new Set(attributes.flatMap((value) => (value ?? '').split(/\s+/).filter(Boolean)));
}

function selectsDrawn(selector: string, drawn: ReadonlySet<string>): boolean {
    return [...selector.matchAll(/\.([\w-]+)/g)].every((match) => drawn.has(match[1] as string));
}

function collapse(rule: string): string {
    return rule.replaceAll(/\s+/g, ' ').replaceAll('; }', ';}');
}

function round(value: number): number {
    return Math.round(value * 100) / 100;
}

interface Markup {
    body: string;
    rootClass: string;
}

interface Box {
    height: number;
    width: number;
    x: number;
    y: number;
}

type Page = Awaited<ReturnType<Awaited<ReturnType<typeof chromium.launch>>['newPage']>>;

const FAVICON_THEME = `.haus-ghost {
    --haus-ghost-scatter: 0.94;
    --haus-ghost-scatter-mid: 0.98;
    --haus-ghost-scatter-outer: 0.96;
    --haus-ghost-edge: 0.75;
}`;

const SKIPPED_SELECTOR = /^@|--animated|--lively|\[data-theme|\.dark |^html\./;

const PAD_RATIO = 0.04;

const MARK_CSS_PATHS = ['haus-ghost.css', 'haus-ghost-pieces.css'].map((file) =>
    fileURLToPath(new URL(`../src/components/${file}`, import.meta.url))
);
const DEFAULT_OUT_DIR = fileURLToPath(new URL('../public', import.meta.url));

if (import.meta.main) {
    for (const icon of Object.keys(FAVICON_MARKS) as AppIcon[]) {
        for (const file of await renderFavicon({ icon })) {
            console.log(`[haus] ${icon} favicon rendered to ${file}`);
        }
    }
}

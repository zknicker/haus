import { copyFile, mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from '@playwright/test';
import type { GlassPiece } from '../src/components/haus-ghost-figure.ts';
import { BODY_PATH } from '../src/components/haus-ghost-paths.ts';
import { SANTA_PIECES } from '../src/components/haus-santa-ghost-palette.ts';
import type { MeshFootprint } from './render-icon-mesh-figure.ts';
import { nightcapProfile } from './render-icon-mesh-nightcap.ts';
import { GHOST_FOOTPRINT, renderIconMesh } from './render-icon-mesh.ts';

const GHOST_LAYERS: readonly { from: string; to: string }[] = [
    { from: 'Untitled Project - New Group (1).png', to: 'eyes.png' },
    { from: 'transparent-ghost.png', to: 'transparent-ghost.png' },
    { from: 'mesh-gradient.png', to: 'mesh-gradient.png' },
];

const SHELLED_PIECES: ReadonlySet<string> = new Set(['cone']);

export async function renderChristmasIcon(assetsDir = ASSETS_DIR): Promise<readonly string[]> {
    await mkdir(assetsDir, { recursive: true });
    const written: string[] = [];
    for (const layer of GHOST_LAYERS) {
        const to = path.join(assetsDir, layer.to);
        await copyFile(path.join(GHOST_ASSETS_DIR, layer.from), to);
        written.push(to);
    }

    const browser = await chromium.launch();
    try {
        const page = await browser.newPage();
        const [ghost, ...boxes] = await measureBoxes(page, [
            BODY_PATH,
            ...SANTA_PIECES.map((piece) => piece.figure.body),
        ]);
        for (const [index, piece] of SANTA_PIECES.entries()) {
            const box = boxes[index];
            if (!(ghost && box)) {
                throw new Error(`christmas icon: could not measure the ${piece.id} piece`);
            }
            const footprint = pieceFootprint(ghost, box, piece.place);
            written.push(
                await renderIconMesh({
                    outPath: path.join(assetsDir, `${piece.id}.png`),
                    profile: nightcapProfile(piece, footprint),
                })
            );
            if (SHELLED_PIECES.has(piece.id)) {
                const shell = path.join(assetsDir, `${piece.id}-shell.png`);
                await writeFile(shell, await renderShell(page, piece, footprint, box));
                written.push(shell);
            }
        }
    } finally {
        await browser.close();
    }
    return written;
}

function pieceFootprint(ghost: Box, piece: Box, place: GlassPiece['place']): MeshFootprint {
    const { canvas, content } = GHOST_FOOTPRINT;
    const scaleX = (content.right - content.left - 1) / ghost.width;
    const scaleY = (content.bottom - content.top - 1) / ghost.height;
    const toCanvasX = (x: number) => content.left + 0.5 + (x - ghost.x) * scaleX;
    const toCanvasY = (y: number) => content.top + 0.5 + (y - ghost.y) * scaleY;
    const left = place.x + piece.x * place.scale;
    const top = place.y + piece.y * place.scale;

    return {
        canvas,
        content: {
            bottom: toCanvasY(top + piece.height * place.scale) + 0.5,
            left: toCanvasX(left) - 0.5,
            right: toCanvasX(left + piece.width * place.scale) + 0.5,
            top: toCanvasY(top) - 0.5,
        },
    };
}

async function renderShell(page: Page, piece: GlassPiece, footprint: MeshFootprint, box: Box) {
    const { canvas, content } = footprint;
    const scaleX = (content.right - content.left - 1) / box.width;
    const scaleY = (content.bottom - content.top - 1) / box.height;
    const x = content.left + 0.5 - box.x * scaleX;
    const y = content.top + 0.5 - box.y * scaleY;
    await page.setViewportSize(canvas);
    await page.setContent(
        `<style>html,body{margin:0;padding:0;background:transparent}</style><svg id="shell" xmlns="http://www.w3.org/2000/svg" width="${canvas.width}" height="${canvas.height}" viewBox="0 0 ${canvas.width} ${canvas.height}"><path d="${piece.figure.body}" fill="#fff" transform="translate(${x} ${y}) scale(${scaleX} ${scaleY})"/></svg>`
    );
    return await page.locator('#shell').screenshot({ omitBackground: true });
}

async function measureBoxes(page: Page, paths: readonly string[]): Promise<readonly Box[]> {
    await page.setContent(
        `<svg xmlns="http://www.w3.org/2000/svg">${paths.map((d) => `<path d="${d}"/>`).join('')}</svg>`
    );
    return await page.evaluate(() =>
        [...document.querySelectorAll('path')].map((element) => {
            const { height, width, x, y } = element.getBBox();
            return { height, width, x, y };
        })
    );
}

interface Box {
    height: number;
    width: number;
    x: number;
    y: number;
}

type Page = Awaited<ReturnType<Awaited<ReturnType<typeof chromium.launch>>['newPage']>>;

const ASSETS_DIR = fileURLToPath(
    new URL('../../../assets/christmas-icon.icon/Assets', import.meta.url)
);
const GHOST_ASSETS_DIR = fileURLToPath(
    new URL('../../../assets/mac-icon.icon/Assets', import.meta.url)
);

if (import.meta.main) {
    for (const file of await renderChristmasIcon(process.argv[2] ?? ASSETS_DIR)) {
        console.log(`[haus] christmas icon layer written to ${file}`);
    }
}

import type { RooflineSnow } from '../../../lib/roofline-snow.ts';
import { artImage, hollyArt, isArtReady, snowArt } from './art.ts';
import { paintBulbs } from './bulbs.ts';
import { createFlurriesRenderer, type FlurriesRenderer } from './flurries-gl.ts';
import { type FrameLoop, type FrameMode, startFrameLoop } from './frame-loop.ts';
import { hollySprigs } from './geometry.ts';
import {
    initialLightsOn,
    type LightsOn,
    lightsOnBurst,
    spendLightsOn,
    stepLightsOn,
} from './lights-on.ts';
import {
    emptyLayout,
    measureRoofline,
    type RooflineLayout,
    type RooflinePlacement,
    rooflineNeighbors,
} from './measure.ts';
import { paintSnowLayer } from './snow-layer.ts';

export interface RooflineParts {
    bulbs: HTMLCanvasElement;
    flurries: HTMLCanvasElement;
    root: HTMLElement;
    snow: HTMLCanvasElement;
}

export interface RooflineLook {
    dark: boolean;
    snow: RooflineSnow;
}

export interface Roofline {
    stop(): void;
    update(look: RooflineLook): void;
}

const maxScale = 2;

export function startRoofline(parts: RooflineParts, placement: RooflinePlacement) {
    const bulbContext = parts.bulbs.getContext('2d');
    const snowContext = parts.snow.getContext('2d');
    const scratch = document.createElement('canvas');
    const holly = artImage(hollyArt);
    let flurries: FlurriesRenderer | null = createFlurriesRenderer(parts.flurries);
    let flurriesLost = false;
    let look: RooflineLook | null = null;
    let layout: RooflineLayout = emptyLayout;
    let lights: LightsOn = initialLightsOn();
    let snowDirty = true;
    let stopped = false;

    const paintSnow = (current: RooflineLook, scale: number) => {
        const resized = fitCanvas(parts.snow, layout.width, layout.height, scale);
        if (!(snowContext && (resized || snowDirty))) {
            return;
        }
        snowDirty = false;
        const art = snowArt[current.snow];
        const tile = artImage(art.source);
        const sprig = isArtReady(holly) ? holly : null;
        paintSnowLayer(snowContext, scratch, {
            dark: current.dark,
            holly: sprig,
            scale,
            sprigs: hollySprigs({
                aspect: sprig ? sprig.naturalHeight / sprig.naturalWidth : 1,
                leadEnd: layout.leadEnd,
                width: layout.width,
            }),
            tile: isArtReady(tile) ? tile : null,
            tileHeight: art.height,
            width: layout.width,
        });
    };
    const paintBulbFrame = (current: RooflineLook, scale: number, time: number) => {
        if (!bulbContext) {
            return;
        }
        fitCanvas(parts.bulbs, layout.width, layout.height, scale);
        bulbContext.setTransform(1, 0, 0, 1, 0, 0);
        bulbContext.clearRect(0, 0, parts.bulbs.width, parts.bulbs.height);
        bulbContext.setTransform(scale, 0, 0, scale, 0, 0);
        const { hang } = snowArt[current.snow];
        paintBulbs(bulbContext, layout.bulbs, { dark: current.dark, hang, lights, time });
    };
    const draw = (time: number, mode: FrameMode) => {
        if (!look) {
            return;
        }
        const next = stepLightsOn(lights, time, mode);
        if (lights.phase === 'waiting' && next.phase !== 'waiting') {
            spendLightsOn();
        }
        lights = next;
        const scale = Math.min(maxScale, window.devicePixelRatio || 1);
        paintSnow(look, scale);
        paintBulbFrame(look, scale, time);
        if (flurries && !flurriesLost) {
            const { height, width } = layout;
            flurries.draw({ height, light: !look.dark, scale, time, width });
        }
    };
    const loop: FrameLoop = startFrameLoop(parts.root, draw, {
        displayRate: () => lightsOnBurst(lights),
        ready: () => layout.width > 0,
    });

    const requestArt = (source: string) => {
        const image = artImage(source);
        if (isArtReady(image)) {
            return;
        }
        image.decode().then(
            () => {
                if (!stopped) {
                    snowDirty = true;
                    loop.wake();
                }
            },
            (error: unknown) => console.warn('Roofline art failed to load.', source, error)
        );
    };
    requestArt(hollyArt);

    const measure = () => {
        layout = measureRoofline(parts.root, placement);
        snowDirty = true;
        loop.wake();
    };
    const resizeObserver = new ResizeObserver(measure);
    const neighborObserver = new MutationObserver(measure);
    resizeObserver.observe(parts.root);
    for (const neighbor of rooflineNeighbors(parts.root, placement)) {
        resizeObserver.observe(neighbor);
        neighborObserver.observe(neighbor, { childList: true, subtree: true });
    }

    const onContextLost = (event: Event) => {
        event.preventDefault();
        flurriesLost = true;
    };
    const onContextRestored = () => {
        flurries = createFlurriesRenderer(parts.flurries);
        flurriesLost = false;
        loop.wake();
    };
    parts.flurries.addEventListener('webglcontextlost', onContextLost);
    parts.flurries.addEventListener('webglcontextrestored', onContextRestored);

    return {
        stop() {
            stopped = true;
            loop.stop();
            resizeObserver.disconnect();
            neighborObserver.disconnect();
            parts.flurries.removeEventListener('webglcontextlost', onContextLost);
            parts.flurries.removeEventListener('webglcontextrestored', onContextRestored);
            flurries?.dispose();
        },
        update(next) {
            if (look?.dark === next.dark && look.snow === next.snow) {
                return;
            }
            look = next;
            requestArt(snowArt[next.snow].source);
            snowDirty = true;
            loop.wake();
        },
    } satisfies Roofline;
}

function fitCanvas(canvas: HTMLCanvasElement, width: number, height: number, scale: number) {
    const backingWidth = Math.max(1, Math.round(width * scale));
    const backingHeight = Math.max(1, Math.round(height * scale));
    if (canvas.width === backingWidth && canvas.height === backingHeight) {
        return false;
    }
    canvas.width = backingWidth;
    canvas.height = backingHeight;
    return true;
}

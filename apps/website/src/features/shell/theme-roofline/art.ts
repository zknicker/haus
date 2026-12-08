import type { RooflineSnow } from '../../../lib/roofline-snow.ts';
import hollySource from './assets/holly.png';
import iciclesSource from './assets/snow-icicles.png';
import puffySource from './assets/snow-puffy.png';
import softSource from './assets/snow-soft.png';

interface SnowArt {
    readonly hang: number;
    readonly height: number;
    readonly source: string;
}

export const snowArt: Readonly<Record<RooflineSnow, SnowArt>> = {
    icicles: { hang: 2.6, height: 17, source: iciclesSource },
    puffy: { hang: 4.6, height: 17, source: puffySource },
    soft: { hang: 1.2, height: 8, source: softSource },
};

export const hollyArt = hollySource;

const images = new Map<string, HTMLImageElement>();

export function artImage(source: string): HTMLImageElement {
    let image = images.get(source);
    if (!image) {
        image = new Image();
        image.decoding = 'async';
        image.src = source;
        images.set(source, image);
    }
    return image;
}

export function isArtReady(image: HTMLImageElement): boolean {
    return image.complete && image.naturalWidth > 0;
}

export interface Span {
    end: number;
    start: number;
}

export interface BulbSlot {
    slot: number;
    x: number;
}

export interface SnowTile {
    left: number;
    mirrored: boolean;
    width: number;
}

export interface ArtBox {
    height: number;
    left: number;
    mirrored: boolean;
    top: number;
    width: number;
}

export const bulbSpacing = 40;
const gridPhase = 14;
const bulbHalfWidth = 7;
const bulbReach = 10;
export const tileOverlap = 0.35;
export const sprigWidth = 22;
const sprigTop = -5;
const leadSprigInset = 7;
const endSprigOverhang = 3;

export function bulbSlots({
    skip,
    start,
    width,
}: {
    skip: readonly Span[];
    start: number;
    width: number;
}) {
    const bulbs: BulbSlot[] = [];
    for (let slot = 0; ; slot++) {
        const x = start + gridPhase + slot * bulbSpacing;
        if (x + bulbHalfWidth > width) {
            return bulbs;
        }
        const blocked = skip.some((span) => x + bulbReach > span.start && x - bulbReach < span.end);
        if (!blocked) {
            bulbs.push({ slot, x });
        }
    }
}

export function snowTiles(width: number, tileWidth: number) {
    if (!(tileWidth > 0)) {
        return [] satisfies SnowTile[];
    }
    const tiles: SnowTile[] = [];
    for (let index = 0; index * tileWidth < width; index++) {
        tiles.push({
            left: index * tileWidth - tileOverlap,
            mirrored: index % 2 === 1,
            width: tileWidth + tileOverlap * 2,
        });
    }
    return tiles;
}

export function hollySprigs({
    aspect,
    leadEnd,
    width,
}: {
    aspect: number;
    leadEnd: number | null;
    width: number;
}) {
    const height = sprigWidth * aspect;
    const end: ArtBox = {
        height,
        left: width + endSprigOverhang - sprigWidth,
        mirrored: true,
        top: sprigTop,
        width: sprigWidth,
    };
    if (leadEnd === null) {
        return [end] satisfies ArtBox[];
    }
    const lead: ArtBox = {
        height,
        left: leadEnd - leadSprigInset,
        mirrored: false,
        top: sprigTop,
        width: sprigWidth,
    };
    return [lead, end] satisfies ArtBox[];
}

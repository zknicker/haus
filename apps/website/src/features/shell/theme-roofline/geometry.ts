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
const endSprigOverhang = 3;

export function bulbSlots({ skip, width }: { skip: readonly Span[]; width: number }) {
    const bulbs: BulbSlot[] = [];
    for (let slot = 0; ; slot++) {
        const x = gridPhase + slot * bulbSpacing;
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

export function hollySprig({ aspect, width }: { aspect: number; width: number }) {
    return {
        height: sprigWidth * aspect,
        left: width + endSprigOverhang - sprigWidth,
        mirrored: true,
        top: sprigTop,
        width: sprigWidth,
    } satisfies ArtBox;
}

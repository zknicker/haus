import { expect, test } from 'bun:test';
import { bulbSlots, hollySprig, snowTiles, sprigWidth, tileOverlap } from './geometry.ts';

test('the web strip hangs bulbs only between the Haus mark and the gear', () => {
    const mark = { end: 39, start: 17 };
    const gear = { end: 236, start: 208 };
    const bulbs = bulbSlots({ skip: [mark, gear], width: 248 });

    expect(bulbs.map((bulb) => bulb.x)).toEqual([54, 94, 134, 174]);
});

test('a bulb keeps its slot, so its color and clock, while controls move past it', () => {
    const before = bulbSlots({ skip: [{ end: 80, start: 0 }], width: 300 });
    const after = bulbSlots({ skip: [{ end: 160, start: 0 }], width: 300 });

    expect(before.map((bulb) => bulb.x)).toEqual([94, 134, 174, 214, 254]);
    expect(after).toEqual(before.slice(2));
});

test('the snow tile alternates mirrored copies and overlaps every join', () => {
    const tiles = snowTiles(400, 130);

    expect(tiles.map((tile) => tile.mirrored)).toEqual([false, true, false, true]);
    expect(tiles[0]?.left).toBeCloseTo(-tileOverlap);
    for (const [index, tile] of tiles.entries()) {
        expect(tile.width).toBeCloseTo(130 + tileOverlap * 2);
        const next = tiles[index + 1];
        if (next) {
            expect(tile.left + tile.width - next.left).toBeCloseTo(tileOverlap * 2);
        }
    }
    const last = tiles.at(-1);
    expect((last?.left ?? 0) + (last?.width ?? 0)).toBeGreaterThanOrEqual(400);
    expect(snowTiles(400, 0)).toEqual([]);
});

test('holly tucks in, mirrored, at the trailing edge', () => {
    const sprig = hollySprig({ aspect: 160 / 150, width: 248 });

    expect(sprig).toMatchObject({ left: 229, mirrored: true, top: -5, width: sprigWidth });
    expect(sprig.height).toBeCloseTo((sprigWidth * 160) / 150);
});

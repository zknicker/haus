import { describe, expect, test } from 'bun:test';
import { EYES_PATH } from './haus-ghost-paths.ts';

describe('Haus ghost eyes', () => {
    test('are stadiums, with no corner anywhere on them', () => {
        const eyes = readSubpaths(EYES_PATH);

        expect(eyes).toHaveLength(2);
        for (const eye of eyes) {
            expect(eye.map((segment) => segment.letter).join('')).toBe('MLCCLCC');
            for (const turn of turnsDegrees(eye)) {
                expect(turn).toBeLessThan(0.05);
            }
        }
    });

    test('sit where the app-icon eye layer puts them', () => {
        const [left, right] = readSubpaths(EYES_PATH).map(box);

        expect(left).toEqual({ x: 87.25, y: 50.21, width: 29.18, height: 51.87 });
        expect(right).toEqual({ x: 129.31, y: 51.38, width: 26.99, height: 48.99 });
    });
});

type Point = readonly [number, number];

interface Segment {
    letter: string;
    points: Point[];
}

function readSubpaths(d: string) {
    return d
        .split('z')
        .filter((subpath) => subpath.trim().length > 0)
        .map((subpath) =>
            [...subpath.matchAll(/([MLC])([^MLCz]*)/g)].map(([, letter, args]) => ({
                letter: letter as string,
                points: pairUp((args?.match(/-?[\d.]+/g) ?? []).map(Number)),
            }))
        );
}

function pairUp(numbers: number[]) {
    return numbers.flatMap((value, index) =>
        index % 2 === 1 ? [[numbers[index - 1] as number, value] as Point] : []
    );
}

function turnsDegrees(segments: Segment[]) {
    let at = segments[0]?.points[0] as Point;
    const sides = segments.slice(1).map((segment) => {
        const from = at;
        at = segment.points.at(-1) as Point;
        const straight = segment.letter === 'L';
        return {
            arriving: straight ? from : (segment.points[1] as Point),
            end: at,
            leaving: straight ? at : (segment.points[0] as Point),
        };
    });
    return sides.map(({ arriving, end }, index) => {
        const next = sides[(index + 1) % sides.length]?.leaving as Point;
        const [ix, iy] = [end[0] - arriving[0], end[1] - arriving[1]];
        const [ox, oy] = [next[0] - end[0], next[1] - end[1]];
        return Math.abs((Math.atan2(ix * oy - iy * ox, ix * ox + iy * oy) * 180) / Math.PI);
    });
}

function box(segments: Segment[]) {
    let at = segments[0]?.points[0] as Point;
    const outline: Point[] = [at];
    for (const segment of segments.slice(1)) {
        const end = segment.points.at(-1) as Point;
        if (segment.letter === 'C') {
            for (let step = 1; step < 512; step++) {
                outline.push(onCubic(at, segment.points, end, step / 512));
            }
        }
        outline.push(end);
        at = end;
    }
    const round = (value: number) => Math.round(value * 100) / 100;
    const spread = (index: 0 | 1) => outline.map((point) => point[index] as number);
    const x = spread(0);
    const y = spread(1);
    return {
        height: round(Math.max(...y) - Math.min(...y)),
        width: round(Math.max(...x) - Math.min(...x)),
        x: round(Math.min(...x)),
        y: round(Math.min(...y)),
    };
}

function onCubic(from: Point, handles: Point[], to: Point, t: number) {
    const [first, second] = handles as [Point, Point, Point];
    const u = 1 - t;
    const at = (index: 0 | 1) =>
        u ** 3 * (from[index] as number) +
        3 * u * u * t * (first[index] as number) +
        3 * u * t * t * (second[index] as number) +
        t ** 3 * (to[index] as number);
    return [at(0), at(1)] satisfies Point;
}

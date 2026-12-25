import { expect, test } from 'bun:test';
import { measureRoofline } from './measure.ts';

test('bulbs leave room for every control in the strip, measured from the sidebar’s own edge', () => {
    const roofline = sidebar({
        controls: [box(120, 148), box(152, 204), box(210, 210)],
        left: 20,
        right: 300,
    });

    expect(measureRoofline(roofline)).toEqual({
        bulbs: [
            { slot: 0, x: 14 },
            { slot: 1, x: 54 },
            { slot: 5, x: 214 },
            { slot: 6, x: 254 },
        ],
        height: 44,
        width: 280,
    });
});

test('a sidebar with no strip hangs bulbs all the way across', () => {
    const roofline = { ...box(0, 100), parentElement: { querySelector: () => null } };

    expect(measureRoofline(roofline as unknown as HTMLElement).bulbs.map(({ x }) => x)).toEqual([
        14, 54,
    ]);
});

function sidebar({ controls, left, right }: { controls: Stub[]; left: number; right: number }) {
    const strip = { ...box(left, right), querySelectorAll: () => controls };
    return {
        ...box(left, right),
        parentElement: { querySelector: () => strip },
    } as unknown as HTMLElement;
}

interface Stub {
    getBoundingClientRect: () => { height: number; left: number; right: number; width: number };
}

function box(left: number, right: number) {
    return {
        getBoundingClientRect: () => ({ height: 44, left, right, width: right - left }),
    } satisfies Stub;
}

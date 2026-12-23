import { expect, test } from 'bun:test';
import { screenPosition } from './screen-input.ts';
test('control ignores letterboxing and uses the visible picture after resizing', () => {
    const box = { width: 800, height: 600, left: 70, top: 10 };
    const at = (x: number, y: number) => screenPosition(box, 1600, 800, { clientX: x, clientY: y });
    expect(at(470, 310)).toEqual({ x: 0.5, y: 0.5 });
    expect(at(470, 109)).toBeNull();
    expect(at(270, 110)).toEqual({ x: 0.25, y: 0 });
    expect(at(870, 510)).toEqual({ x: 1, y: 1 });
    expect(at(871, 510)).toBeNull();
    expect(screenPosition(box, 300, 600, { clientX: 75, clientY: 140 })).toBeNull();
    expect(screenPosition(box, 0, 0, { clientX: 470, clientY: 310 })).toBeNull();
});

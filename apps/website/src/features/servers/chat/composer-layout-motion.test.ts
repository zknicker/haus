import { expect, test } from 'vitest';
import { composerCompactLineTop, composerLayoutDelta } from './composer-layout-motion.ts';

test('inverts a layout shift so the visual position stays continuous', () => {
    expect(composerLayoutDelta({ from: { x: 348, y: 1009 }, to: { x: 315, y: 941 } })).toEqual({
        x: 33,
        y: 68,
    });
});

test('wrapped compact text starts from the line it painted before wrapping', () => {
    expect(composerCompactLineTop({ height: 42, lineHeight: 21, top: 998.5 })).toBe(1009);
    expect(composerCompactLineTop({ height: 21, lineHeight: 21, top: 1009 })).toBe(1009);
});

import { expect, test } from 'bun:test';
import { isDoubleClickEcho } from './library-selection.ts';

test('only a quick second press at the same spot echoes the open', () => {
    const open = { at: 1000, x: 200, y: 120 };

    expect(isDoubleClickEcho(open, { at: 1250, x: 201, y: 121 })).toBe(true);
    expect(isDoubleClickEcho(open, { at: 1250, x: 200, y: 180 })).toBe(false);
    expect(isDoubleClickEcho(open, { at: 1600, x: 200, y: 120 })).toBe(false);
    expect(isDoubleClickEcho(null, open)).toBe(false);
});

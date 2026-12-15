const { expect, test } = require('bun:test');
const { placeGuide } = require('./permission-guide.cjs');
test('guide uses free space beside Settings on the same display', () => {
    const area = { x: -1600, y: 25, width: 1600, height: 900 };
    expect(placeGuide(area, { X: -1500, Y: 100, Width: 800 })).toMatchObject({ x: -688, y: 100 });
    expect(placeGuide(area, { X: -900, Y: 700, Width: 800 })).toMatchObject({ x: -1222, y: 673 });
    expect(placeGuide(area, null)).toMatchObject({ x: -322 });
});
test('a resized guide stays centered with the Settings list and clear of the dock', () => {
    const area = { x: 0, y: 24, width: 1440, height: 800 };
    const settings = { X: 230, Y: 80, Width: 800, Height: 600 };
    expect(placeGuide(area, settings, 300)).toEqual({ x: 1042, y: 230, width: 310, height: 300 });
    expect(placeGuide(area, { ...settings, Y: 500 }, 400).y).toBe(412);
});

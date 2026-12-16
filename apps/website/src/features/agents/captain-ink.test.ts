import { expect, test } from 'bun:test';
import { captainInk } from './captain-ink.ts';

test('Captain names and mentions clear 4.5:1 across light and dark canvases', () => {
    for (const color of [
        '#ffffff',
        '#000000',
        '#ffcb38',
        '#00ffff',
        '#251049',
        '#888888',
        '#00ff00',
        '#ff00ff',
        '#0000ff',
        '#ff0000',
    ]) {
        const [light, dark] = captainInk(color).match(/#[\da-f]{6}/gu) ?? [];
        if (!(light && dark)) {
            throw new Error('Expected both ink colors');
        }
        expect(contrast(light, '#ebebec')).toBeGreaterThanOrEqual(4.5);
        expect(contrast(dark, '#383838')).toBeGreaterThanOrEqual(4.5);
    }
    expect(captainInk('#ffffff')).toContain(', #ffffff)');
    expect(captainInk('#000000')).toStartWith('light-dark(#000000,');
    expect(captainInk('var(--success)')).toBe('var(--success)');
});

function contrast(a: string, b: string) {
    const luminance = (hex: string) => {
        const channel = (start: number) => {
            const c = Number.parseInt(hex.slice(start, start + 2), 16) / 255;
            return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
        };
        return 0.2126 * channel(1) + 0.7152 * channel(3) + 0.0722 * channel(5);
    };
    const x = luminance(a);
    const y = luminance(b);
    return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

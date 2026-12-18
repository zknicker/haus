import { join } from 'node:path';
import { type ElectronApplication, expect } from '@playwright/test';

interface Frame {
    height: number;
    textX: number;
    textY: number;
}
type Trace = Record<'expand' | 'collapse' | 'compact', Frame[]>;

export async function compareComposerPixels(
    app: ElectronApplication,
    output: string,
    times: number[],
    electron: Trace,
    nova: Trace
) {
    const frames = [
        { name: 'single', frame: nova.compact[0] },
        ...(['expand', 'collapse'] as const).flatMap((mode) =>
            times.map((time, i) => ({
                name: mode + '-' + time,
                frame: nova[mode][i],
            }))
        ),
    ];
    const captures = [
        ...frames.map(({ name, frame }) => ({
            file: join(output, 'nova-' + name + '.png'),
            frame,
        })),
        { file: join(output, 'electron-single.png'), frame: electron.compact[0] },
        { file: join(output, 'electron-expand-300.png'), frame: electron.expand.at(-1)! },
    ];
    const pixels = await app.evaluate(
        ({ nativeImage }, inputs) =>
            inputs.map(({ file, frame }) => {
                const image = nativeImage.createFromPath(file);
                const { width, height } = image.getSize();
                const scale = Math.round(height / 146);
                const rgba = image.toBitmap();
                if (!scale || !rgba.every((byte, i) => i % 4 !== 3 || byte === 255)) {
                    throw new Error('Missing opaque composer image ' + file);
                }
                const red = (x: number, y: number) => rgba[4 * (width * y + x) + 2];
                const x0 = Math.round((frame.textX + 6) * scale);
                const y0 = Math.round((140 - frame.textY) * scale);
                let ink = 0;
                for (let y = y0; y < y0 + 21 * scale; y += 1) {
                    for (let x = x0; x < x0 + 62 * scale; x += 1) {
                        if (red(x, y) < 90) {
                            ink += 1;
                        }
                    }
                }

                const start = Math.round((140 - frame.height) * scale) - 3;
                const edge = (x: number) => {
                    for (let y = start; y < start + 20 * scale; y += 1) {
                        if (red(x, y) < 249) {
                            return y;
                        }
                    }
                    throw new Error('Missing visible stroke in ' + file);
                };
                const top = edge(78 * scale);
                const profile = [4, 6, 8, 10, 12, 15].map(
                    (inset) => (edge((6 + inset) * scale) - top) / scale
                );
                return { ink, profile, scale };
            }),
        captures
    );
    const native = pixels.slice(0, frames.length);
    const minimumInk = Math.min(...native.map(({ ink }) => ink)) / native[0].ink;
    expect(minimumInk, 'The first line stays visible throughout the animation').toBeGreaterThan(
        0.7
    );
    const compare = (actual: (typeof pixels)[number], expected: (typeof pixels)[number]) => {
        const error = Math.max(...actual.profile.map((v, i) => Math.abs(v - expected.profile[i])));
        expect(error, 'Composer edge outside one capture pixel').toBeLessThanOrEqual(
            1 / Math.min(actual.scale, expected.scale)
        );
        return { error, nova: actual.profile, electron: expected.profile };
    };
    const disabledSendRGB = await app.evaluate(
        ({ nativeImage }, paths) =>
            paths.map((path) => {
                const image = nativeImage.createFromPath(path);
                const { width, height } = image.getSize();
                const leftOfArrow = Math.floor(width / 5);
                const i = 4 * (width * Math.floor(height / 2) + leftOfArrow);
                return [...image.toBitmap().subarray(i, i + 3)].reverse();
            }),
        ['electron-cleared', 'nova-clearing', 'nova-cleared'].map((name) =>
            join(output, name + '.png')
        )
    );
    for (const rgb of disabledSendRGB) {
        expect(rgb).toHaveLength(3);
        const error = Math.max(...rgb.map((byte, i) => Math.abs(byte - disabledSendRGB[0][i])));
        expect(error, 'Disabled Send fill ' + JSON.stringify(disabledSendRGB)).toBeLessThanOrEqual(
            3
        );
    }
    return {
        disabledSendRGB,
        minimumInk,
        compact: compare(native[0], pixels[frames.length]),
        expanded: compare(native[times.length], pixels[frames.length + 1]),
    };
}

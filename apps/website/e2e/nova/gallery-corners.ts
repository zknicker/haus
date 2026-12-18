import { join } from 'node:path';
import { type ElectronApplication, expect, type Locator } from '@playwright/test';

const controls = [
    { name: 'button', capture: 'button', radius: 10.8 },
    { name: 'hover', capture: 'hover', radius: 10.8 },
    { name: 'switch', capture: 'off', radius: 8.1 },
] as const;
const slopes = [0.5, 1, 2];
const captureRoundingTolerance = 0.65;

export async function referenceCorner(name: string, target: Locator) {
    const { radius, shape } = await target.evaluate((node) => {
        const style = getComputedStyle(node);
        const { width, height } = node.getBoundingClientRect();
        return {
            radius: Math.min(Number.parseFloat(style.borderTopRightRadius), width / 2, height / 2),
            shape: style.getPropertyValue('corner-top-right-shape'),
        };
    });
    expect(
        ['superellipse(1.5)', 'superellipse(1)', 'round'],
        name + ' Haus corner shape'
    ).toContain(shape);
    return {
        [name + 'CornerRadius']: radius,
        [name + 'CornerExponent']: shape === 'superellipse(1.5)' ? 1.5 : 1,
    };
}

export async function sidebarCorners(header: Locator) {
    const search = header.getByRole('button', { name: 'Search', exact: true });
    const create = header.getByRole('button', { name: 'New', exact: true });
    await expect(create).toBeVisible();
    const pill = await search.boundingBox();
    const plus = await create.boundingBox();
    if (!pill || !plus) {
        throw new Error('Missing sidebar controls');
    }
    return {
        ...(await referenceCorner('sidebarSearch', search)),
        ...(await referenceCorner('sidebarNew', create)),
        sidebarSearchHeight: pill.height,
        sidebarNewWidth: plus.width,
        sidebarNewHeight: plus.height,
        sidebarGap: plus.x - pill.x - pill.width,
    };
}

export async function measureCorners(
    app: ElectronApplication,
    output: string,
    reference: Readonly<Record<string, number>>
) {
    const images = controls.flatMap(({ capture }) => [
        { path: join(output, capture + '.png'), scale: 1 },
        { path: join(output, 'native', capture + '.png'), scale: 2 },
    ]);
    const contours = await app.evaluate(
        ({ nativeImage }, { images: files, slopes: rays }) =>
            files.map(({ path, scale }) => {
                const image = nativeImage.createFromPath(path);
                const { width, height } = image.getSize();
                const pixels = image.toBitmap();
                const probeX = Math.floor(width * 0.66);
                const probeY = Math.floor(height * 0.32);
                const channels = [0, 1, 2];
                const delta = channels.map(
                    (c) => pixels[4 * (probeY * width + probeX) + c] - pixels[c]
                );
                const contrast = delta.reduce((sum, value) => sum + value * value, 0);
                if (contrast < 100) {
                    throw new Error('Missing corner foreground in ' + path);
                }
                const coverage = (x: number, y: number) => {
                    const offset = 4 * (y * width + x);
                    return (
                        channels.reduce(
                            (sum, c) => sum + (pixels[offset + c] - pixels[c]) * delta[c],
                            0
                        ) / contrast
                    );
                };
                const sample = (x: number, y: number) => {
                    const ix = Math.floor(x);
                    const iy = Math.floor(y);
                    const horizontal = x - ix;
                    const vertical = y - iy;
                    const top =
                        coverage(ix, iy) * (1 - horizontal) + coverage(ix + 1, iy) * horizontal;
                    const bottom =
                        coverage(ix, iy + 1) * (1 - horizontal) +
                        coverage(ix + 1, iy + 1) * horizontal;
                    return top * (1 - vertical) + bottom * vertical;
                };
                const edge = (line: (distance: number) => number, limit: number, step = 1) => {
                    let before = line(0);
                    for (let distance = step; distance <= limit; distance += step) {
                        const after = line(distance);
                        if (after >= 0.5) {
                            return distance - step + (step * (0.5 - before)) / (after - before);
                        }
                        before = after;
                    }
                    throw new Error('Missing corner edge in ' + path);
                };
                const right =
                    width -
                    2 -
                    edge(
                        (distance) => sample(width - 2 - distance, Math.floor(height / 2)),
                        width * 0.28
                    );
                const top = edge((distance) => sample(probeX, distance), height * 0.49);
                const bottom =
                    height -
                    2 -
                    edge((distance) => sample(probeX, height - 2 - distance), height * 0.49);
                return rays.map((slope) => {
                    const dx = 1 / Math.hypot(1, slope);
                    const dy = slope * dx;
                    const upper = edge(
                        (distance) => sample(right - dx * distance, top + dy * distance),
                        12 * scale,
                        0.25
                    );
                    const lower = edge(
                        (distance) => sample(right - dx * distance, bottom - dy * distance),
                        12 * scale,
                        0.25
                    );
                    return (upper + lower) / (2 * scale);
                });
            }),
        { images, slopes }
    );

    return Object.fromEntries(
        controls.map(({ name, radius }, index) => {
            const exponent = reference[name + 'CornerExponent'];
            const hausRadius = reference[name + 'CornerRadius'];
            const haus = contours[index * 2];
            const gallery = contours[index * 2 + 1];
            expect(hausRadius, name + ' Haus corner radius').toBeCloseTo(radius, 2);
            const sq = slopes.map((slope) => cornerDistance(radius, slope, 2 ** exponent));
            const rounded = slopes.map((slope) => cornerDistance(radius, slope, 2));
            const error = (actual: number[], expected: number[]) =>
                actual.reduce((sum, value, i) => sum + Math.abs(value - expected[i]), 0) /
                actual.length;
            expect(
                Math.max(...haus.map((value, i) => Math.abs(value - gallery[i]))),
                name + ' Haus / Gallery corner contour'
            ).toBeLessThanOrEqual(captureRoundingTolerance);
            for (const [client, points] of [
                ['Haus', haus],
                ['Gallery', gallery],
            ] as const) {
                expect(
                    error(points, sq) + 0.18,
                    `${name} ${client} squircle versus circular arc`
                ).toBeLessThan(error(points, rounded));
            }
            return [
                name,
                {
                    hausRadius,
                    shape: `superellipse(${exponent})`,
                    galleryRadius: mean(gallery.map((distance, i) => (distance * radius) / sq[i])),
                    haus,
                    gallery,
                    squircle: sq,
                    circular: rounded,
                },
            ];
        })
    );
}

function cornerDistance(radius: number, slope: number, power: number) {
    const dx = 1 / Math.hypot(1, slope);
    const dy = slope * dx;
    let lower = 0;
    let upper = radius;
    for (let i = 0; i < 20; i += 1) {
        const distance = (lower + upper) / 2;
        const curve =
            (1 - (distance * dx) / radius) ** power + (1 - (distance * dy) / radius) ** power;
        if (curve > 1) {
            lower = distance;
        } else {
            upper = distance;
        }
    }
    return (lower + upper) / 2;
}

function mean(values: number[]) {
    return values.reduce((sum, value) => sum + value, 0) / values.length;
}

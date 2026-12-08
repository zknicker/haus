import { expect, test } from 'bun:test';
import { encodePng } from '../avatar-generation/normalization.ts';
import blippyAvatarPath from '../development/seed-avatars/blippy.png' with { type: 'file' };
import tinyAvatarPath from '../development/seed-avatars/tiny.png' with { type: 'file' };
import { avatarColorFor } from './avatar-color.ts';
import { AvatarRejectedError } from './avatar-errors.ts';

const edge = 64;

test('a green avatar maps to Green and an orange one to Orange', async () => {
    expect(await avatarColorFor(solid([46, 160, 67]))).toBe('#16a34a');
    expect(await avatarColorFor(solid([240, 120, 30]))).toBe('#ea580c');
});

test('a near-grey avatar has no colour, so the App falls back to the id', async () => {
    expect(await avatarColorFor(solid([128, 130, 132]))).toBeNull();
    expect(await avatarColorFor(solid([250, 250, 250]))).toBeNull();
});

test('white background, black outline and transparency do not outvote a small coloured face', async () => {
    const pixels = Buffer.alloc(edge * edge * 4);
    for (let index = 0; index < edge * edge; index += 1) {
        const x = index % edge;
        const y = Math.floor(index / edge);
        const inFace = Math.hypot(x - edge / 2, y - edge / 2) < edge / 5;
        const rgba = inFace
            ? [37, 99, 235, 255]
            : x < 4
              ? [10, 10, 10, 255]
              : y < 8
                ? [255, 0, 0, 0]
                : [252, 252, 252, 255];
        pixels.set(rgba, index * 4);
    }
    expect(await avatarColorFor(encodePng({ height: edge, pixels, width: edge }))).toBe('#2563eb');
});

test('the demo avatars match their faces: Tiny green, Blippy blue', async () => {
    expect(await avatarColorFor(await read(tinyAvatarPath))).toBe('#16a34a');
    expect(await avatarColorFor(await read(blippyAvatarPath))).toBe('#2563eb');
});

test('bytes that do not decode are rejected as an image', async () => {
    const corrupt = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3]);
    await expect(avatarColorFor(corrupt)).rejects.toBeInstanceOf(AvatarRejectedError);
});

function solid(rgb: [number, number, number]) {
    const pixels = Buffer.alloc(edge * edge * 4);
    for (let index = 0; index < edge * edge; index += 1) {
        pixels.set([...rgb, 255], index * 4);
    }
    return encodePng({ height: edge, pixels, width: edge });
}

async function read(path: string) {
    return new Uint8Array(await Bun.file(path).arrayBuffer());
}

import { type AvatarColor, agentColorPresets } from '@haus/api';
import { AvatarRejectedError } from './avatar-errors.ts';
import { sampleAvatarPixels } from './avatar-pixels.ts';

const minAlpha = 128;
const minLightness = 0.25;
const maxLightness = 0.93;
const minChroma = 0.04;
const minChromaPerPixel = 0.012;

const presetHues = agentColorPresets
    .filter((preset) => preset.label !== 'Slate')
    .map((preset) => ({ color: preset.color, lab: hexToOklab(preset.color) }));

export async function avatarColorFor(source: Uint8Array) {
    const pixels = await sampleAvatarPixels(source).catch(() => {
        throw new AvatarRejectedError('media_type', 'Those bytes do not decode as an image.');
    });
    return dominantPreset(pixels);
}

function dominantPreset(pixels: Uint8Array) {
    const votes = new Map<AvatarColor, number>();
    let opaque = 0;
    let weight = 0;
    for (let index = 0; index + 3 < pixels.length; index += 4) {
        if ((pixels[index + 3] ?? 0) < minAlpha) {
            continue;
        }
        opaque += 1;
        const lab = srgbToOklab(pixels[index] ?? 0, pixels[index + 1] ?? 0, pixels[index + 2] ?? 0);
        const chroma = Math.hypot(lab.a, lab.b);
        if (lab.l < minLightness || lab.l > maxLightness || chroma < minChroma) {
            continue;
        }
        const preset = nearestPreset(lab, chroma);
        votes.set(preset, (votes.get(preset) ?? 0) + chroma);
        weight += chroma;
    }
    if (opaque === 0 || weight / opaque < minChromaPerPixel) {
        return null;
    }
    return [...votes].reduce((best, entry) => (entry[1] > best[1] ? entry : best))[0];
}

function nearestPreset(lab: Oklab, chroma: number) {
    const hueA = lab.a / chroma;
    const hueB = lab.b / chroma;
    let best = presetHues[0];
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const preset of presetHues) {
        const presetChroma = Math.hypot(preset.lab.a, preset.lab.b);
        const distance = Math.hypot(
            hueA - preset.lab.a / presetChroma,
            hueB - preset.lab.b / presetChroma
        );
        if (distance < bestDistance) {
            best = preset;
            bestDistance = distance;
        }
    }
    if (!best) {
        throw new Error('Agent colour presets are empty.');
    }
    return best.color;
}

interface Oklab {
    a: number;
    b: number;
    l: number;
}

function hexToOklab(hex: string) {
    return srgbToOklab(
        Number.parseInt(hex.slice(1, 3), 16),
        Number.parseInt(hex.slice(3, 5), 16),
        Number.parseInt(hex.slice(5, 7), 16)
    );
}

function srgbToOklab(red: number, green: number, blue: number) {
    const r = toLinear(red);
    const g = toLinear(green);
    const b = toLinear(blue);
    const l = Math.cbrt(0.412_221_470_8 * r + 0.536_332_536_3 * g + 0.051_445_992_9 * b);
    const m = Math.cbrt(0.211_903_498_2 * r + 0.680_699_545_1 * g + 0.107_396_956_6 * b);
    const s = Math.cbrt(0.088_302_461_9 * r + 0.281_718_837_6 * g + 0.629_978_700_5 * b);
    return {
        a: 1.977_998_495_1 * l - 2.428_592_205 * m + 0.450_593_709_9 * s,
        b: 0.025_904_037_1 * l + 0.782_771_766_2 * m - 0.808_675_766 * s,
        l: 0.210_454_255_3 * l + 0.793_617_785 * m - 0.004_072_046_8 * s,
    };
}

function toLinear(channel: number) {
    const value = channel / 255;
    return value <= 0.040_45 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
}

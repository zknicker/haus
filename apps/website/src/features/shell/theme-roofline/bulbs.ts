import type { BulbSlot } from './geometry.ts';
import { type BulbLight, bulbDelay, bulbLight, type LightsOn } from './lights-on.ts';

type Rgb = readonly [number, number, number];

const toyColors: readonly [Rgb, ...Rgb[]] = [
    [255, 64, 64],
    [255, 196, 46],
    [44, 200, 106],
    [58, 140, 255],
    [255, 104, 184],
];
const swellSeconds = 3.4;
const swellPeriodMin = 9;
const swellPeriodRange = 14;
const warmWhite: Rgb = [255, 214, 150];

export interface BulbPaint {
    dark: boolean;
    hang: number;
    lights: LightsOn;
    time: number;
}

export function bulbColor(slot: number) {
    return toyColors[slot % toyColors.length] ?? toyColors[0];
}

export function bulbSwell(slot: number, time: number) {
    const seed = slotHash(slot + 11);
    const period = swellPeriodMin + seed * swellPeriodRange;
    const phase = (time + seed * 97) % period;
    return phase < swellSeconds ? Math.sin((Math.PI * phase) / swellSeconds) ** 2 : 0;
}

export function paintBulbs(
    ctx: CanvasRenderingContext2D,
    bulbs: readonly BulbSlot[],
    { dark, hang, lights, time }: BulbPaint
) {
    const socket = socketGradient(ctx, dark);
    const run = { first: bulbs[0]?.x ?? 0, last: bulbs.at(-1)?.x ?? 0 };
    for (const { slot, x } of bulbs) {
        paintBulb(ctx, {
            color: bulbColor(slot),
            dark,
            light: bulbLight(lights, time, bulbDelay(x, run)),
            socket,
            swell: bulbSwell(slot, time),
            x,
            y: hang,
        });
    }
}

function paintBulb(
    ctx: CanvasRenderingContext2D,
    {
        color,
        dark,
        light,
        socket,
        swell,
        x,
        y,
    }: {
        color: Rgb;
        dark: boolean;
        light: BulbLight;
        socket: CanvasGradient;
        swell: number;
        x: number;
        y: number;
    }
) {
    const bright = 0.86 + 0.14 * swell;
    const { glow, lit, warm } = light;
    ctx.save();
    ctx.translate(x, y);
    if (lit > 0.001) {
        halo(ctx, {
            alpha: (dark ? 0.4 : 0.24) * (0.85 + 0.35 * swell) * lit * glow,
            color: mix(color, warmWhite, warm),
            dark,
            radius: (dark ? 24 : 14) * (1 + 0.18 * swell) * (0.75 + 0.25 * glow),
            y: 14.5,
        });
    }
    ctx.fillStyle = dark ? '#3f6e50' : '#1d4a2e';
    roundRect(ctx, -2.3, -1.4, 4.6, 3.6, 1);
    ctx.fill();
    ctx.fillStyle = socket;
    roundRect(ctx, -3.1, 1.6, 6.2, 5.6, 1.8);
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,0.22)';
    ctx.lineWidth = 0.6;
    ctx.beginPath();
    ctx.moveTo(-2.6, 3.6);
    ctx.lineTo(2.6, 3.6);
    ctx.moveTo(-2.6, 5.3);
    ctx.lineTo(2.6, 5.3);
    ctx.stroke();
    ctx.translate(0, 6.8);
    const body = ctx.createRadialGradient(-1.4, 5, 0.5, 0, 6.5, 11.5);
    body.addColorStop(0, rgb(mix(lift(dim(color, 0.55), 0.2), lift(color, 0.5 * bright), lit)));
    body.addColorStop(0.45, rgb(mix(dim(color, 0.4), lift(color, 0.06 * bright), lit)));
    body.addColorStop(1, rgb(mix(dim(color, 0.22), dim(color, 0.58 + 0.12 * bright), lit)));
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.moveTo(-2.9, 0);
    ctx.bezierCurveTo(-6.6, 2.4, -6.4, 9.8, 0, 15);
    ctx.bezierCurveTo(6.4, 9.8, 6.6, 2.4, 2.9, 0);
    ctx.closePath();
    ctx.fill();
    ctx.lineCap = 'round';
    const gloss = 0.5 + 0.5 * lit;
    ctx.strokeStyle = `rgba(255,255,255,${0.85 * gloss})`;
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-3.3, 3.2);
    ctx.quadraticCurveTo(-4.6, 6.6, -2.7, 9.6);
    ctx.stroke();
    ctx.fillStyle = `rgba(255,255,255,${0.75 * gloss})`;
    ctx.beginPath();
    ctx.arc(-1.4, 11.4, 0.75, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
}

function halo(
    ctx: CanvasRenderingContext2D,
    {
        alpha,
        color,
        dark,
        radius,
        y,
    }: { alpha: number; color: Rgb; dark: boolean; radius: number; y: number }
) {
    const channels = rgbChannels(color);
    const glow = ctx.createRadialGradient(0, y, 0, 0, y, radius);
    glow.addColorStop(0, `rgba(${channels},${alpha})`);
    glow.addColorStop(0.35, `rgba(${channels},${alpha * 0.32})`);
    glow.addColorStop(1, `rgba(${channels},0)`);
    ctx.globalCompositeOperation = dark ? 'lighter' : 'source-over';
    ctx.fillStyle = glow;
    ctx.fillRect(-radius, y - radius, radius * 2, radius * 2);
    ctx.globalCompositeOperation = 'source-over';
}

function socketGradient(ctx: CanvasRenderingContext2D, dark: boolean) {
    const socket = ctx.createLinearGradient(-3.1, 0, 3.1, 0);
    socket.addColorStop(0, dark ? '#2a5a3a' : '#1f4d30');
    socket.addColorStop(0.4, dark ? '#4f8a62' : '#3b7a50');
    socket.addColorStop(1, dark ? '#1c3f29' : '#163a24');
    return socket;
}

function roundRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number
) {
    ctx.beginPath();
    ctx.moveTo(x + radius, y);
    ctx.arcTo(x + width, y, x + width, y + height, radius);
    ctx.arcTo(x + width, y + height, x, y + height, radius);
    ctx.arcTo(x, y + height, x, y, radius);
    ctx.arcTo(x, y, x + width, y, radius);
    ctx.closePath();
}

const lift = (color: Rgb, amount: number) =>
    [
        color[0] + (255 - color[0]) * amount,
        color[1] + (255 - color[1]) * amount,
        color[2] + (255 - color[2]) * amount,
    ] satisfies Rgb;

const dim = (color: Rgb, amount: number) =>
    [color[0] * amount, color[1] * amount, color[2] * amount] satisfies Rgb;

const mix = (from: Rgb, to: Rgb, amount: number) =>
    [
        from[0] + (to[0] - from[0]) * amount,
        from[1] + (to[1] - from[1]) * amount,
        from[2] + (to[2] - from[2]) * amount,
    ] satisfies Rgb;

const rgbChannels = (color: Rgb) => color.map((channel) => Math.round(channel)).join(',');

const rgb = (color: Rgb) => `rgb(${rgbChannels(color)})`;

function slotHash(value: number) {
    return Math.abs((Math.sin(value * 12.9898 + 4.1) * 43_758.5453) % 1);
}

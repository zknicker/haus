import type { FrameMode } from './frame-loop.ts';

export type LightsOn =
    | { phase: 'waiting' }
    | { phase: 'playing'; start: number }
    | { phase: 'lit' };

export interface BulbLight {
    glow: number;
    lit: number;
    warm: number;
}

export const lightsOnLeadIn = 0.2;
export const lightsOnSpread = 1.04;
export const flickerSeconds = 0.26;
export const bloomSeconds = 0.6;
export const lightsOnSeconds = lightsOnLeadIn + lightsOnSpread + bloomSeconds;
const wavePxPerSecond = 1000;

export const steadyLight: BulbLight = { glow: 1, lit: 1, warm: 0 };
const darkLight: BulbLight = { glow: 0, lit: 0, warm: 0 };
const waiting: LightsOn = { phase: 'waiting' };
const lit: LightsOn = { phase: 'lit' };

export function stepLightsOn(state: LightsOn, time: number, mode: FrameMode) {
    if (state.phase === 'lit') {
        return state;
    }
    if (mode === 'still') {
        return lit;
    }
    if (state.phase === 'waiting') {
        return (mode === 'running' ? { phase: 'playing', start: time } : state) satisfies LightsOn;
    }
    return (time - state.start >= lightsOnSeconds ? lit : state) satisfies LightsOn;
}

export function lightsOnBurst(state: LightsOn) {
    return state.phase === 'playing';
}

export function bulbDelay(x: number, run: { first: number; last: number }) {
    const length = run.last - run.first;
    if (length <= 0) {
        return lightsOnLeadIn;
    }
    const spread = Math.min(lightsOnSpread, length / wavePxPerSecond);
    return lightsOnLeadIn + ((x - run.first) / length) * spread;
}

export function bulbLight(state: LightsOn, time: number, delay: number) {
    if (state.phase === 'lit') {
        return steadyLight;
    }
    if (state.phase === 'waiting') {
        return darkLight;
    }
    return switchOn(time - state.start - delay);
}

export function switchOn(since: number) {
    if (since <= 0) {
        return darkLight;
    }
    const level = flickerLevel(since);
    const bloom =
        since > 0.16 && since < bloomSeconds
            ? Math.sin((Math.PI * (since - 0.16)) / (bloomSeconds - 0.16))
            : 0;
    return {
        glow: 1 + 0.45 * bloom,
        lit: level,
        warm: 0.45 * (1 - level) + 0.4 * bloom,
    } satisfies BulbLight;
}

let armed = true;

export function initialLightsOn() {
    return (armed ? waiting : lit) satisfies LightsOn;
}

export function spendLightsOn() {
    armed = false;
}

export function armLightsOn() {
    armed = true;
}

function flickerLevel(since: number) {
    if (since < 0.06) {
        return 0.75 * (since / 0.06);
    }
    if (since < 0.11) {
        return 0.75 - 0.4 * ((since - 0.06) / 0.05);
    }
    if (since < flickerSeconds) {
        return 0.35 + 0.65 * easeOut((since - 0.11) / (flickerSeconds - 0.11));
    }
    return 1;
}

const easeOut = (value: number) => 1 - (1 - Math.min(1, Math.max(0, value))) ** 3;

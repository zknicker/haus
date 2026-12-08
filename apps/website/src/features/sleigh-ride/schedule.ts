import type { ColorThemeDefinition } from '../../lib/color-themes.ts';
import type { LocalDay } from '../advent/local-today.ts';

export const departureDelayMs = 1000;

export function departureHour({ forcedMode }: Pick<ColorThemeDefinition, 'forcedMode'>): number {
    return forcedMode === 'light' ? 12 : 17;
}

export function dayKey({ day, month, year }: LocalDay): string {
    return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export interface ArmInput {
    readonly departureHour: number;
    readonly flownOn: string | null;
    readonly forced: boolean;
    readonly hour: number;
    readonly reducedMotion: boolean;
    readonly today: string;
}

export function shouldArm(input: ArmInput): boolean {
    if (input.reducedMotion) {
        return false;
    }
    if (input.forced) {
        return true;
    }
    return input.flownOn !== input.today && input.hour >= input.departureHour;
}

export interface WatchSignals {
    readonly focused: boolean;
    readonly onScreen: boolean;
    readonly reducedMotion: boolean;
    readonly visible: boolean;
}

export interface DepartureSignals extends WatchSignals {
    readonly atTop: boolean;
    readonly ready: boolean;
    readonly sinceLoadMs: number;
}

export function departureGate(signals: DepartureSignals): 'abort' | 'depart' | 'wait' {
    if (signals.reducedMotion) {
        return 'abort';
    }
    const watchable =
        isWatched(signals) &&
        signals.ready &&
        signals.atTop &&
        signals.sinceLoadMs >= departureDelayMs;
    return watchable ? 'depart' : 'wait';
}

export interface FlightClock {
    readonly elapsed: number;
    readonly lastTick: number | null;
}

export const groundedClock: FlightClock = { elapsed: 0, lastTick: null };

export function advanceFlight(
    clock: FlightClock,
    now: number,
    signals: WatchSignals
): { clock: FlightClock; mode: 'grounded' | 'held' | 'running' } {
    if (signals.reducedMotion) {
        return { clock, mode: 'grounded' };
    }
    if (!isWatched(signals)) {
        return { clock: { elapsed: clock.elapsed, lastTick: null }, mode: 'held' };
    }
    const step = clock.lastTick === null ? 0 : Math.min(now - clock.lastTick, 250) / 1000;
    return { clock: { elapsed: clock.elapsed + step, lastTick: now }, mode: 'running' };
}

function isWatched(signals: WatchSignals): boolean {
    return signals.focused && signals.visible && signals.onScreen;
}

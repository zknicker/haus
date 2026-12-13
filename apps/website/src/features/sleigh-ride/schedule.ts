import type { ColorThemeDefinition } from '../../lib/color-themes.ts';
import type { LocalDay } from '../advent/local-today.ts';

export const departureDelayMs = 1000;

export function departureHour({ forcedMode }: Pick<ColorThemeDefinition, 'forcedMode'>) {
    return forcedMode === 'light' ? 12 : 17;
}

export function dayKey({ day, month, year }: LocalDay) {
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

export function shouldArm(input: ArmInput) {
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

export function departureGate(signals: DepartureSignals) {
    if (signals.reducedMotion) {
        return 'abort' satisfies 'abort' | 'depart' | 'wait';
    }
    const watchable =
        isWatched(signals) &&
        signals.ready &&
        signals.atTop &&
        signals.sinceLoadMs >= departureDelayMs;
    return (watchable ? 'depart' : 'wait') satisfies 'abort' | 'depart' | 'wait';
}

export interface FlightClock {
    readonly elapsed: number;
    readonly lastTick: number | null;
}

export const groundedClock: FlightClock = { elapsed: 0, lastTick: null };

export function advanceFlight(clock: FlightClock, now: number, signals: WatchSignals) {
    if (signals.reducedMotion) {
        return { clock, mode: 'grounded' } satisfies {
            clock: FlightClock;
            mode: 'grounded' | 'held' | 'running';
        };
    }
    if (!isWatched(signals)) {
        return { clock: { elapsed: clock.elapsed, lastTick: null }, mode: 'held' } satisfies {
            clock: FlightClock;
            mode: 'grounded' | 'held' | 'running';
        };
    }
    const step = clock.lastTick === null ? 0 : Math.min(now - clock.lastTick, 250) / 1000;
    return { clock: { elapsed: clock.elapsed + step, lastTick: now }, mode: 'running' } satisfies {
        clock: FlightClock;
        mode: 'grounded' | 'held' | 'running';
    };
}

function isWatched(signals: WatchSignals) {
    return signals.focused && signals.visible && signals.onScreen;
}

export interface TraceScale {
    readonly scaleMs: number;
    readonly ticks: readonly number[];
}

const maxIntervals = 4;

const second = 1000;
const minute = 60 * second;
const hour = 60 * minute;

const tickSteps: readonly number[] = [
    1,
    2,
    5,
    10,
    20,
    50,
    100,
    200,
    500,
    second,
    2 * second,
    5 * second,
    10 * second,
    20 * second,
    30 * second,
    minute,
    2 * minute,
    5 * minute,
    10 * minute,
    15 * minute,
    30 * minute,
    hour,
    2 * hour,
    6 * hour,
    12 * hour,
    24 * hour,
];

export function readTraceScale(axisMs: number): TraceScale | null {
    if (!(Number.isFinite(axisMs) && axisMs > 0)) {
        return null;
    }
    const step =
        tickSteps.find((candidate) => axisMs / candidate <= maxIntervals) ??
        Math.ceil(axisMs / maxIntervals / (24 * hour)) * 24 * hour;
    const intervals = Math.max(1, Math.ceil(axisMs / step - 1e-9));
    return {
        scaleMs: intervals * step,
        ticks: Array.from({ length: intervals + 1 }, (_, index) => index * step),
    };
}

export function formatTraceTick(ms: number): string {
    if (ms === 0) {
        return '0';
    }
    if (ms < second) {
        return `${ms}ms`;
    }
    if (ms < minute) {
        return `${ms / second}s`;
    }
    if (ms < hour) {
        const minutes = Math.floor(ms / minute);
        const seconds = Math.round((ms % minute) / second);
        return seconds === 0 ? `${minutes}m` : `${minutes}m ${seconds}s`;
    }
    const hours = Math.floor(ms / hour);
    const minutes = Math.round((ms % hour) / minute);
    return minutes === 0 ? `${hours}h` : `${hours}h ${minutes}m`;
}

export function placeTick(ms: number, scaleMs: number): string {
    const percent = scaleMs > 0 ? Math.min(100, (ms / scaleMs) * 100) : 0;
    return `calc(${percent}% - ${percent / 100}px)`;
}

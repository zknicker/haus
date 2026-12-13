export interface SweepTimers {
    clearInterval(timer: ReturnType<typeof setInterval>): void;
    setInterval(callback: () => void, milliseconds: number): ReturnType<typeof setInterval>;
}

export interface BootSweep {
    close(): Promise<void>;
}

export function startBootSweep(options: {
    intervalMs: number;
    name: string;
    run(closing: AbortSignal): Promise<unknown>;
    timers?: SweepTimers;
}) {
    const timers = options.timers ?? defaultSweepTimers;
    const closing = new AbortController();
    let inFlight: Promise<void> | null = null;

    const run = () => {
        if (inFlight || closing.signal.aborted) {
            return;
        }
        inFlight = options
            .run(closing.signal)
            .then(() => undefined)
            .catch((error: unknown) => {
                console.error(
                    `[haus] the ${options.name} failed`,
                    error instanceof Error ? error.name : 'unknown error'
                );
            })
            .finally(() => {
                inFlight = null;
            });
    };

    const interval = timers.setInterval(run, options.intervalMs);
    interval.unref?.();
    run();

    return {
        async close() {
            closing.abort();
            timers.clearInterval(interval);
            await inFlight;
        },
    } satisfies BootSweep;
}

const defaultSweepTimers: SweepTimers = {
    clearInterval: (timer) => clearInterval(timer),
    setInterval: (callback, milliseconds) => setInterval(callback, milliseconds),
};

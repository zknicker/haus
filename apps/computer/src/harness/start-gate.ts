import { settle } from '@haus/effect';
import { Data, Duration, Effect } from 'effect';
import type { DaemonRuntime } from '../daemon-runtime.ts';

export const maxConcurrentHarnessStarts = 5;
export const harnessStartupDeadlineMs = 120_000;

export class HarnessStartupTimeoutError extends Error {
    constructor(deadlineMs: number) {
        super(
            `The Agent runtime did not finish starting within ${Math.round(deadlineMs / 1000)} seconds (startup timed out).`
        );
        this.name = 'HarnessStartupTimeoutError';
    }
}

class HarnessStartFailure extends Data.TaggedError('HarnessStartFailure')<{
    readonly cause: unknown;
}> {}

export interface StartupWindow {
    abandoned(): boolean;
    signal: AbortSignal;
}

export function runHarnessStart<T>(
    runtime: DaemonRuntime,
    outer: AbortSignal | undefined,
    deadlineMs: number,
    operation: (window: StartupWindow) => Promise<T>
): Promise<T> {
    const start = Effect.tryPromise({
        catch: (cause) => new HarnessStartFailure({ cause }),
        try: (signal) => operation({ abandoned: () => signal.aborted, signal }),
    }).pipe(
        Effect.timeoutFail({
            duration: Duration.millis(deadlineMs),
            onTimeout: () =>
                new HarnessStartFailure({ cause: new HarnessStartupTimeoutError(deadlineMs) }),
        }),
        startGate(runtime).withPermits(1)
    );
    return settle(runtime, start, {
        mapFailure: (failure) => failure.cause,
        onInterrupted: () => {
            throw outer?.reason ?? new Error('The Agent runtime start was interrupted.');
        },
        signal: outer,
    });
}

const gates = new WeakMap<DaemonRuntime, Effect.Semaphore>();

function startGate(runtime: DaemonRuntime): Effect.Semaphore {
    let gate = gates.get(runtime);
    if (!gate) {
        gate = runtime.runSync(Effect.makeSemaphore(maxConcurrentHarnessStarts));
        gates.set(runtime, gate);
    }
    return gate;
}

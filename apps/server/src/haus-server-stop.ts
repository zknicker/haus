export const serverStopDeadlineMs = 15_000;

export type StopSignal = 'SIGINT' | 'SIGTERM';

export interface ServerStopInput {
    close(): Promise<void>;
    deadlineMs?: number;
    exit(code: number): void;
    log(line: string): void;
    reportFailure(error: unknown): void;
    signal: string;
}

export interface StopSignalSource {
    on(signal: StopSignal, listener: () => void): unknown;
}

export function handleStopSignals(
    signals: StopSignalSource,
    stop: Omit<ServerStopInput, 'signal'>
): void {
    let stopping = false;
    for (const signal of ['SIGTERM', 'SIGINT'] as const) {
        signals.on(signal, () => {
            if (stopping) {
                stop.log('[haus] second signal; exiting now');
                stop.exit(1);
                return;
            }
            stopping = true;
            void stopServer({ ...stop, signal });
        });
    }
}

// WARNING: A signal handler cancels the default exit and `bun --watch` keeps an empty event loop alive, so this must end the process itself.
export async function stopServer(input: ServerStopInput): Promise<void> {
    const startedAt = performance.now();
    const elapsed = () => Math.round(performance.now() - startedAt);
    const deadlineMs = input.deadlineMs ?? serverStopDeadlineMs;
    input.log(`[haus] shutdown started (${input.signal})`);

    let deadline: ReturnType<typeof setTimeout> | undefined;
    const outcome = await Promise.race([
        input.close().then(
            () => 'closed' as const,
            (error: unknown) => {
                input.reportFailure(error);
                return 'failed' as const;
            }
        ),
        new Promise<'pending'>((resolve) => {
            deadline = setTimeout(() => resolve('pending'), deadlineMs);
        }),
    ]);
    clearTimeout(deadline);

    if (outcome === 'pending') {
        input.log(`[haus] shutdown still pending after ${elapsed()}ms; exiting`);
        input.exit(1);
        return;
    }
    input.log(`[haus] shutdown finished in ${elapsed()}ms`);
    input.exit(outcome === 'closed' ? 0 : 1);
}

export const stoppedTurnSettleMs = 20_000;

export class StoppedTurnTimeoutError extends Error {
    constructor(runtimeId: string, timeoutMs: number) {
        super(`The stopped ${runtimeId} turn timed out after ${timeoutMs / 1000}s winding down.`);
        this.name = 'StoppedTurnTimeoutError';
    }
}

export async function settleStoppedTurn(
    turn: { settle(): Promise<unknown> },
    runtimeId: string,
    timeoutMs = stoppedTurnSettleMs
): Promise<void> {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const deadline = new Promise<never>((_, reject) => {
        timer = setTimeout(
            () => reject(new StoppedTurnTimeoutError(runtimeId, timeoutMs)),
            timeoutMs
        );
    });
    try {
        await Promise.race([turn.settle(), deadline]);
    } finally {
        clearTimeout(timer);
    }
}

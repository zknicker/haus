import type { RunTurnResult } from './run-turn.ts';
import { RunnerReplacedError } from './turn-failure.ts';

export type RunningTurns = ReturnType<typeof runningTurns>;

export function runningTurns(
    active: ReadonlyMap<string, { readonly controller: AbortController }>
) {
    const turns = new Set<Promise<void>>();
    let wereCut = false;
    return {
        cut() {
            wereCut = true;
            for (const run of active.values()) {
                run.controller.abort(new RunnerReplacedError());
            }
        },
        async finished() {
            while (turns.size > 0) {
                await Promise.allSettled(turns);
            }
        },
        get size() {
            return turns.size;
        },
        track(turn: Promise<void>) {
            turns.add(turn);
            const forget = () => turns.delete(turn);
            turn.then(forget, forget);
            return turn;
        },
        get wereCut() {
            return wereCut;
        },
    };
}

export function cutTurnResult(result: RunTurnResult, signal: AbortSignal) {
    if (result.status === 'completed' || !(signal.reason instanceof RunnerReplacedError)) {
        return result;
    }
    const cut: RunTurnResult = { ...result, failure: signal.reason, status: 'interrupted' };
    return cut;
}

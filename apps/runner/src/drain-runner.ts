import type { InvocationClock } from './invocations/invocation-clock.ts';
import type { openServerLink } from './server-link.ts';
import type { RunningTurns } from './turn/running-turns.ts';

export const drainLimitMs = 5 * 60_000;
export const cutSettleMs = 40_000;
export const linkCloseMs = 5000;

export async function drainRunner(input: {
    clock: InvocationClock;
    link: Pick<ReturnType<typeof openServerLink>, 'cancelOpen' | 'close' | 'drain'>;
    log: (line: string) => void;
    turns: Pick<RunningTurns, 'cut' | 'finished' | 'size'>;
}) {
    const { clock, link, log, turns } = input;
    link.drain();
    if (turns.size > 0) {
        log(`Runner is draining ${turns.size} running turn(s) for up to ${drainLimitMs / 1000} s.`);
    }
    if (!(await finishedWithin(clock, turns.finished(), drainLimitMs))) {
        log(`Runner is cutting ${turns.size} turn(s) that outlasted the drain.`);
        turns.cut();
        link.cancelOpen();
        if (!(await finishedWithin(clock, turns.finished(), cutSettleMs))) {
            log(`Runner left ${turns.size} turn(s) for the next runner to settle.`);
        }
    }
    await finishedWithin(clock, link.close(), linkCloseMs);
}

async function finishedWithin(clock: InvocationClock, work: Promise<void>, limitMs: number) {
    const limit = Promise.withResolvers<false>();
    const timer = clock.schedule(() => limit.resolve(false), limitMs);
    try {
        return await Promise.race([work.then(() => true as const), limit.promise]);
    } finally {
        timer.cancel();
    }
}

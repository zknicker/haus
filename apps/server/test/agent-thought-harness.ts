import type { AgentThoughtFrame } from '@haus/api';
import type {
    ThoughtSource,
    ThoughtSummarizer,
    ThoughtSummary,
} from '../src/server-agents/agent-thought-summarizer.ts';
import { thoughtStillAfterMs } from '../src/server-agents/thought-cadence.ts';

export const at = '2026-09-24T12:00:00.000Z';
export const excerpt =
    'Let me compare the Halloween bids with last week before replying to the user.';

export const pastThoughtGap = thoughtStillAfterMs;

export function fakeTimers(clock: { now: number }) {
    const timers = new Set<{ at: number; run: () => void }>();
    return {
        advance(ms: number) {
            clock.now += ms;
            for (const timer of [...timers].sort((a, b) => a.at - b.at)) {
                if (timer.at <= clock.now) {
                    timers.delete(timer);
                    timer.run();
                }
            }
        },
        schedule(run: () => void, ms: number) {
            const timer = { at: clock.now + ms, run };
            timers.add(timer);
            return () => timers.delete(timer);
        },
    };
}

export function collectBackground() {
    const tasks: Promise<void>[] = [];
    return {
        run: (_operation: string, work: () => Promise<unknown>) => {
            const task = work().then(() => undefined);
            tasks.push(task);
            return task;
        },
        tasks,
    };
}

export function fakeSummarizer(answer: (source: ThoughtSource) => Promise<ThoughtSummary | null>) {
    const seen: ThoughtSource[] = [];
    const summarizer: ThoughtSummarizer = {
        summarize: (source) => {
            seen.push(source);
            return answer(source);
        },
    };
    return { seen, summarizer };
}

export function phrase(agentId: string, runId: string) {
    return {
        agentId,
        at,
        kind: 'phrase',
        runId,
        text: 'Checking Halloween bid changes',
        type: 'agent-thought',
    } satisfies AgentThoughtFrame;
}

export function reasoning(agentId: string, runId: string) {
    return {
        agentId,
        at,
        kind: 'reasoning',
        reasoning: excerpt,
        runId,
        type: 'agent-thought',
    } satisfies AgentThoughtFrame;
}

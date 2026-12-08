import type { ThoughtStream } from './agent-thought-summarizer.ts';

export const thoughtFirstSpacingMs = 1000;
export const thoughtFloorMs = 15_000;
export const thoughtFindingFloorMs = 10_000;
export const thoughtFindingRank = 2;
export const thoughtStillAfterMs = 28_000;
const thoughtCadenceTtlMs = 10 * 60_000;

export interface ThoughtLine {
    announce(): void;
    stream: ThoughtStream;
}

export interface ThoughtJob {
    current(): Promise<boolean>;
    phrase(): Promise<ThoughtLine | null>;
    rank: number;
    run(task: () => Promise<void>): void;
}

/**
 * How one request's thoughts pace themselves (ADR 0036): by workstream, not by
 * a clock. The first frame phrases at once; after a bubble, the next frame
 * waits out a short floor, one waiting at a time (the highest rank, then the
 * newest). A new workstream or finding shows as soon as it is phrased; a line
 * that continues the shown work shows only once the request has been quiet for
 * `thoughtStillAfterMs`, and the freshest such line is held until then.
 * Nothing outlives its request: a frame is phrased and announced only while
 * its request is current, a newer request on the run drops the older one's
 * held and waiting frames, and `endRun` drops the run's. In memory only.
 */
export interface ThoughtCadence {
    endRun(run: string): void;
    offer(key: ThoughtCadenceKey, job: ThoughtJob): void;
}

export interface ThoughtCadenceKey {
    request: string;
    run: string;
}

export function createThoughtCadence(
    options: {
        now?: () => number;
        schedule?: (run: () => void, ms: number) => () => void;
    } = {}
): ThoughtCadence {
    const now = options.now ?? Date.now;
    const schedule = options.schedule ?? scheduleTimeout;
    const requests = new Map<string, RequestCadence>();

    const start = (entry: RequestCadence, job: ThoughtJob) => {
        entry.pending = true;
        entry.lastAt = now();
        job.run(async () => {
            try {
                if (!(await job.current())) {
                    return;
                }
                const line = await job.phrase();
                if (line && !entry.ended && (await job.current())) {
                    decide(entry, line, job);
                }
            } finally {
                entry.pending = false;
                const waiting = entry.waiting;
                entry.waiting = null;
                if (waiting && !entry.ended) {
                    offerTo(entry, waiting);
                }
            }
        });
    };
    const decide = (entry: RequestCadence, line: ThoughtLine, job: ThoughtJob) => {
        const at = now();
        if (
            line.stream === 'new' ||
            entry.shownAt === null ||
            at - entry.shownAt >= thoughtStillAfterMs
        ) {
            show(entry, line.announce);
            return;
        }
        entry.held = { announce: line.announce, current: job.current, run: job.run };
        entry.cancelHeld ??= schedule(
            () => {
                entry.cancelHeld = null;
                const held = entry.held;
                entry.held = null;
                if (held) {
                    held.run(async () => {
                        if (!entry.ended && (await held.current())) {
                            show(entry, held.announce);
                        }
                    });
                }
            },
            entry.shownAt + thoughtStillAfterMs - at
        );
    };
    const show = (entry: RequestCadence, announce: () => void) => {
        announce();
        entry.shownAt = now();
        entry.held = null;
        entry.cancelHeld?.();
        entry.cancelHeld = null;
    };
    const offerTo = (entry: RequestCadence, job: ThoughtJob) => {
        if (entry.pending || entry.cancelWait) {
            entry.waiting = outranks(job, entry.waiting) ? job : entry.waiting;
            return;
        }
        const wait = readyAt(entry, job) - now();
        if (wait <= 0) {
            start(entry, job);
            return;
        }
        entry.waiting = job;
        entry.cancelWait = schedule(() => {
            entry.cancelWait = null;
            const waiting = entry.waiting;
            entry.waiting = null;
            if (waiting) {
                offerTo(entry, waiting);
            }
        }, wait);
    };

    const drop = (key: string, entry: RequestCadence) => {
        end(entry);
        requests.delete(key);
    };

    return {
        endRun(run) {
            for (const [key, entry] of requests) {
                if (entry.run === run) {
                    drop(key, entry);
                }
            }
        },
        offer({ request, run }, job) {
            const at = now();
            const key = `${run}\n${request}`;
            for (const [other, entry] of requests) {
                const superseded = entry.run === run && other !== key;
                if (superseded || (isIdle(entry) && at - entry.lastAt >= thoughtCadenceTtlMs)) {
                    drop(other, entry);
                }
            }
            const entry = requests.get(key) ?? newRequest(run);
            requests.set(key, entry);
            offerTo(entry, job);
        },
    };
}

interface RequestCadence {
    cancelHeld: (() => void) | null;
    cancelWait: (() => void) | null;
    ended: boolean;
    held: { announce: () => void; current: ThoughtJob['current']; run: ThoughtJob['run'] } | null;
    lastAt: number;
    pending: boolean;
    run: string;
    shownAt: number | null;
    waiting: ThoughtJob | null;
}

function newRequest(run: string): RequestCadence {
    return {
        cancelHeld: null,
        cancelWait: null,
        ended: false,
        held: null,
        lastAt: Number.NEGATIVE_INFINITY,
        pending: false,
        run,
        shownAt: null,
        waiting: null,
    };
}

function end(entry: RequestCadence) {
    entry.ended = true;
    entry.cancelHeld?.();
    entry.cancelWait?.();
    entry.cancelHeld = null;
    entry.cancelWait = null;
    entry.held = null;
    entry.waiting = null;
}

function readyAt(entry: RequestCadence, job: ThoughtJob): number {
    const floor = job.rank >= thoughtFindingRank ? thoughtFindingFloorMs : thoughtFloorMs;
    return entry.shownAt === null
        ? entry.lastAt + thoughtFirstSpacingMs
        : Math.max(entry.shownAt + floor, entry.lastAt + thoughtFirstSpacingMs);
}

function outranks(job: ThoughtJob, waiting: ThoughtJob | null): boolean {
    return waiting === null || job.rank >= waiting.rank;
}

function isIdle(entry: RequestCadence): boolean {
    return !(entry.pending || entry.cancelWait || entry.cancelHeld);
}

function scheduleTimeout(run: () => void, ms: number) {
    const timer = setTimeout(run, Math.max(ms, 0));
    timer.unref?.();
    return () => clearTimeout(timer);
}

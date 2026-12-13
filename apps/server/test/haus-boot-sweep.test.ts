import { expect, spyOn, test } from 'bun:test';
import { startBootSweep } from '../src/boot-sweep.ts';

test('close resolves only once the run in flight has settled', async () => {
    const gate = deferred();
    let ran = false;
    const sweep = startBootSweep({
        intervalMs: 60_000,
        name: 'test sweep',
        run: async () => {
            await gate.promise;
            ran = true;
        },
        timers: inertTimers(),
    });

    let closed = false;
    const closing = sweep.close().then(() => {
        closed = true;
    });
    await settleMicrotasks();

    expect(closed).toBe(false);
    expect(ran).toBe(false);

    gate.resolve();
    await closing;
    expect(ran).toBe(true);
});

test('close resolves after a failing run, which is logged by name', async () => {
    const gate = deferred();
    const errors = spyOn(console, 'error');
    try {
        const sweep = startBootSweep({
            intervalMs: 60_000,
            name: 'test sweep',
            run: async () => {
                await gate.promise;
                throw new Error('the sweep exploded');
            },
            timers: inertTimers(),
        });
        gate.resolve();

        await sweep.close();
        expect(errors.mock.calls).toEqual([['[haus] the test sweep failed', 'Error']]);
    } finally {
        errors.mockRestore();
    }
});

test('close aborts the signal the run in flight receives', async () => {
    const gate = deferred();
    const seen: AbortSignal[] = [];
    const sweep = startBootSweep({
        intervalMs: 60_000,
        name: 'test sweep',
        run: async (closing) => {
            seen.push(closing);
            await gate.promise;
        },
        timers: inertTimers(),
    });
    expect(seen.map((signal) => signal.aborted)).toEqual([false]);
    const closed = sweep.close();
    expect(seen.map((signal) => signal.aborted)).toEqual([true]);
    gate.resolve();
    await closed;
});

test('a scheduled tick after close starts nothing', async () => {
    const timers = inertTimers();
    let runs = 0;
    const sweep = startBootSweep({
        intervalMs: 60_000,
        name: 'test sweep',
        run: () => {
            runs += 1;
            return Promise.resolve();
        },
        timers,
    });

    await sweep.close();
    timers.tick();

    expect(runs).toBe(1);
});

function deferred() {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => {
        resolve = done;
    });
    return { promise, resolve };
}

function inertTimers() {
    let scheduled: (() => void) | null = null;
    return {
        clearInterval: (timer: ReturnType<typeof setInterval>) => clearInterval(timer),
        setInterval: (callback: () => void) => {
            scheduled = callback;
            return setInterval(() => undefined, 60_000);
        },
        tick: () => scheduled?.(),
    };
}

function settleMicrotasks() {
    return new Promise<void>((resolve) => {
        setImmediate(resolve);
    });
}

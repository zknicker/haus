import { expect, test } from 'bun:test';
import { createIdleReads } from './idle-reads.ts';

test('runs at most two reads at once, each key once, and stops when disposed', async () => {
    const scheduled: Array<() => void> = [];
    const pending = new Map<string, () => void>();
    const started: string[] = [];
    const read = (key: string) => ({
        key,
        read: () => {
            started.push(key);
            return new Promise<void>((resolve) => pending.set(key, resolve));
        },
    });
    const idle = createIdleReads({
        concurrency: 2,
        schedule: (run) => {
            scheduled.push(run);
            return () => undefined;
        },
    });
    const land = async (key: string) => {
        pending.get(key)?.();
        await Promise.resolve();
        await Promise.resolve();
    };

    idle.enqueue(['a', 'b', 'c', 'a'].map(read));
    idle.enqueue(['b', 'd'].map(read));
    expect(scheduled).toHaveLength(2);
    for (const run of scheduled.splice(0)) {
        run();
    }
    expect(started).toEqual(['a', 'b']);

    await land('a');
    expect(scheduled).toHaveLength(1);
    scheduled.shift()?.();
    expect(started).toEqual(['a', 'b', 'c']);

    idle.dispose();
    await land('b');
    await land('c');
    expect(scheduled).toHaveLength(0);
    expect(started).toEqual(['a', 'b', 'c']);
});

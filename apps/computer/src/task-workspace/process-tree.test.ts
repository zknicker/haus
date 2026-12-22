import { afterEach, describe, expect, test } from 'bun:test';
import { endProcessTree, killProcessGroup } from './process-tree.ts';
import { isAlive } from './task-workspace.fixture.ts';

const started: number[] = [];

afterEach(() => {
    for (const pid of started.splice(0)) {
        if (isAlive(pid)) {
            process.kill(pid, 'SIGKILL');
        }
    }
});

const minuteAgo = () => Date.now() - 60_000;

describe('ending a command', () => {
    test('ends what it left in its group after it exited', async () => {
        const startedMs = Date.now();
        const { left, pid } = await exitedLeavingOne();

        await endProcessTree({ known: [], root: { endedMs: Date.now(), pid, startedMs } }, 2000);
        expect(isAlive(left)).toBe(false);
    });

    test('leaves alone a process that took over its pid', async () => {
        const { pid } = startSleep({ detached: true });
        const earlier = { group: pid, pid, startedMs: minuteAgo() };

        await endProcessTree(
            { known: [earlier], root: { endedMs: null, pid, startedMs: minuteAgo() } },
            100
        );
        expect(isAlive(pid)).toBe(true);
    });

    test('leaves alone a group that took over its number and lost its own leader', async () => {
        const { left, pid } = await exitedLeavingOne();
        const ended = { endedMs: Date.now() - 30_000, pid, startedMs: minuteAgo() };

        await endProcessTree({ known: [], root: ended }, 100);
        expect(isAlive(left)).toBe(true);
    });

    test('never kills a process that only shares the number of an empty group', async () => {
        const child = startSleep({ detached: false });

        killProcessGroup(child.pid);
        child.kill('SIGTERM');
        await child.exited;
        expect(child.signalCode).toBe('SIGTERM');
    });
});

function startSleep(options: { detached: boolean }) {
    const child = Bun.spawn(['/bin/sleep', '30'], options);
    started.push(child.pid);
    return child;
}

async function exitedLeavingOne() {
    const root = Bun.spawn(['/bin/bash', '-c', 'sleep 30 >/dev/null 2>&1 & echo $!'], {
        detached: true,
        stdout: 'pipe',
    });
    const left = Number(await new Response(root.stdout).text());
    started.push(left);
    await root.exited;
    return { left, pid: root.pid };
}

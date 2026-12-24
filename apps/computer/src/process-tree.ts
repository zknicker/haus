import * as z from 'zod';
import { signalProcess } from './invocations/pi/shell.ts';
import { isProcessGroupAlive } from './runtime/process-group-liveness.ts';

export const trackedProcessSchema = z.object({
    group: z.number().int().positive(),
    pid: z.number().int().positive(),
    startedMs: z.number(),
});
export type TrackedProcess = z.infer<typeof trackedProcessSchema>;

export interface RootProcess {
    endedMs: number | null;
    pid: number;
    startedMs: number;
}

export interface TreeSeed {
    known: readonly TrackedProcess[];
    root: RootProcess | null;
}

export interface ListedProcess extends TrackedProcess {
    parent: number;
}

const livenessPollMs = 50;
const startToleranceMs = 2000;

export async function processTree({ known, root }: TreeSeed) {
    const all = await listProcesses();
    const own = all.find(({ pid }) => pid === process.pid)?.group;
    const listed = all.filter(({ group }) => group !== own && group > 1);
    const members = new Set<number>();
    const groups = new Set<number>(root !== null && leadsItsGroup(root, listed) ? [root.pid] : []);
    const join = ({ group, pid }: ListedProcess) => {
        members.add(pid);
        groups.add(group);
    };
    for (const entry of listed) {
        if (known.some((earlier) => isSame(earlier, entry))) {
            join(entry);
        }
    }
    for (let grew = true; grew;) {
        grew = false;
        for (const entry of listed) {
            const related = members.has(entry.parent) || groups.has(entry.group);
            if (related && !members.has(entry.pid)) {
                join(entry);
                grew = true;
            }
        }
    }
    return listed
        .filter(({ pid }) => members.has(pid))
        .map(({ group, pid, startedMs }) => ({ group, pid, startedMs })) satisfies TrackedProcess[];
}

export async function endProcessTree(seed: TreeSeed, graceMs: number) {
    const tree = await processTree(seed);
    const groups = groupsOf(tree);
    for (const group of groups) {
        signalProcess(-group, 'SIGTERM');
    }
    const deadline = Date.now() + graceMs;
    while (groups.some(isProcessGroupAlive) && Date.now() < deadline) {
        await Bun.sleep(livenessPollMs);
    }
    for (const group of groupsOf(await processTree({ known: tree, root: null }))) {
        killProcessGroup(group);
    }
}

export function killProcessGroup(group: number) {
    if (process.platform === 'darwin') {
        signalProcess(-group, 'SIGSTOP');
    }
    signalProcess(-group, 'SIGKILL');
}

function groupsOf(tree: readonly TrackedProcess[]) {
    return [...new Set(tree.map(({ group }) => group))];
}

export async function listProcesses() {
    const child = Bun.spawn(['/bin/ps', '-Ao', 'pid=,ppid=,pgid=,lstart='], {
        env: { LC_ALL: 'C', TZ: 'UTC' },
        stderr: 'ignore',
        stdin: 'ignore',
        stdout: 'pipe',
    });
    const [text] = await Promise.all([new Response(child.stdout).text(), child.exited]);
    return text.split('\n').flatMap((line) => {
        const [, pid, parent, group, started] = processLine.exec(line) ?? [];
        return pid && parent && group && started
            ? [
                  {
                      group: Number(group),
                      parent: Number(parent),
                      pid: Number(pid),
                      startedMs: Date.parse(`${started} UTC`),
                  } satisfies ListedProcess,
              ]
            : [];
    });
}

const processLine = /^\s*(\d+)\s+(\d+)\s+(\d+)\s+(.+?)\s*$/u;

function leadsItsGroup(root: RootProcess, listed: readonly ListedProcess[]) {
    const reused = listed.some(
        ({ pid, startedMs }) => pid === root.pid && !startedTogether(startedMs, root.startedMs)
    );
    const lastStartMs = root.endedMs ?? Number.POSITIVE_INFINITY;
    return (
        !reused &&
        listed.some(
            ({ group, startedMs }) =>
                group === root.pid &&
                startedMs >= root.startedMs - startToleranceMs &&
                startedMs <= lastStartMs
        )
    );
}

function isSame(earlier: TrackedProcess, now: TrackedProcess) {
    return earlier.pid === now.pid && startedTogether(earlier.startedMs, now.startedMs);
}

function startedTogether(one: number, other: number) {
    return Math.abs(one - other) <= startToleranceMs;
}

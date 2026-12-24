import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { waitForChildProcess } from '../invocations/pi/shell.ts';
import { exitStatus } from '../invocations/stream-process.ts';
import {
    endProcessTree,
    processTree,
    type RootProcess,
    type TrackedProcess,
} from '../process-tree.ts';
import { holdWorktree } from '../repos/live-worktrees.ts';
import { touchWorktree } from '../repos/worktree-marker.ts';
import { createOutputRing } from './output-ring.ts';
import { type PersonShell, readPersonEnvironment } from './person-shell.ts';
import type { SetupRecords } from './setup-records.ts';

export interface SetupHost {
    live: { ends: Set<() => Promise<void>>; stopping: boolean };
    person: PersonShell;
    records: SetupRecords;
    refreshMs: number;
    stopGraceMs: number;
}

export interface SetupTarget {
    agentId: string;
    path: string;
    repository: string;
}

export type SetupProcess = Awaited<ReturnType<typeof startSetupProcess>>;

export async function startSetupProcess(host: SetupHost, target: SetupTarget, command: string) {
    const { agentId, path, repository } = target;
    const env = {
        ...(await readPersonEnvironment(host.person, path)),
        CONDUCTOR_WORKSPACE_PATH: path,
    };
    await touchWorktree(path);
    if (host.live.stopping) {
        throw new Error('Haus Computer is stopping. Try again in a moment.');
    }
    const id = `setup_${randomBytes(12).toString('base64url')}`;
    const startedAt = new Date().toISOString();
    const record = host.records.open({ agentId, id, repository, startedAt });
    const output = createOutputRing();
    const { child, release, root } = spawnHeld(command, path, env);
    let tree: TrackedProcess[] = [];
    let ending: Promise<void> | null = null;
    const endTree = () => {
        ending ??= endProcessTree({ known: tree, root }, host.stopGraceMs);
        return ending;
    };
    const refresh = async () => {
        const found = await processTree({ known: tree, root });
        if (ending === null) {
            tree = found;
            await record.save(found);
        }
    };
    const refreshes = setInterval(() => {
        refresh().catch((cause: unknown) => {
            console.error(
                `The processes of ${id} were not read: ${cause instanceof Error ? cause.message : cause}`
            );
        });
    }, host.refreshMs);
    refreshes.unref();
    for (const pipe of [child.stdout, child.stderr]) {
        pipe?.setEncoding('utf8').on('data', output.append);
    }
    const exited = waitForChildProcess(child)
        .then(
            (code) => exitStatus(child, code),
            (cause: unknown) => {
                output.append(`${cause instanceof Error ? cause.message : cause}\n`);
                return null;
            }
        )
        .then(async (code) => {
            clearInterval(refreshes);
            await endTree()
                .then(() => touchWorktree(path))
                .catch((cause: unknown) => {
                    console.error(
                        `${id} did not end cleanly: ${cause instanceof Error ? cause.message : cause}`
                    );
                });
            await record.close();
            return code;
        })
        .finally(() => {
            host.live.ends.delete(end);
            release();
        });
    const end = async () => {
        await endTree();
        await exited;
    };
    host.live.ends.add(end);
    await refresh();
    return { end, exited, output, startedAt };
}

function spawnHeld(command: string, cwd: string, env: Record<string, string>) {
    const release = holdWorktree(cwd);
    try {
        const startedMs = Date.now();
        const child = spawn('/bin/bash', ['-c', command], {
            cwd,
            detached: true,
            env,
            stdio: ['ignore', 'pipe', 'pipe'],
        });
        const root: RootProcess | null =
            child.pid === undefined ? null : { endedMs: null, pid: child.pid, startedMs };
        child.once('exit', () => {
            if (root !== null) {
                root.endedMs = Date.now();
            }
        });
        return { child, release, root };
    } catch (cause) {
        release();
        throw cause;
    }
}

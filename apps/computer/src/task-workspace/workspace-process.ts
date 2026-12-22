import { spawn } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { waitForChildProcess } from '../invocations/pi/shell.ts';
import { exitStatus } from '../invocations/stream-process.ts';
import { holdWorktree } from '../repos/live-worktrees.ts';
import { touchWorktree } from '../repos/worktree-marker.ts';
import { createOutputRing } from './output-ring.ts';
import { worktreePortBase } from './port-blocks.ts';
import {
    endProcessTree,
    processTree,
    type RootProcess,
    type TrackedProcess,
} from './process-tree.ts';
import type { RunOwner, RunRecords } from './run-records.ts';
import {
    type PersonShell,
    readPersonEnvironment,
    workspaceEnvironment,
} from './shell-environment.ts';

export interface WorkspaceHost {
    changed: (agentId: string) => void;
    dataRoot: string;
    live: { ends: Set<() => Promise<void>>; stopping: boolean };
    person: PersonShell;
    records: RunRecords;
    refreshMs: number;
    serverId: string;
    stopGraceMs: number;
}

export interface WorkspaceTarget {
    agentId: string;
    path: string;
    repository: string;
}

export interface WorkspaceStart {
    command: string;
    owner: Pick<RunOwner, 'commandId' | 'kind' | 'name'>;
    target: WorkspaceTarget;
}

export type WorkspaceProcess = Awaited<ReturnType<typeof startWorkspaceProcess>>;

export const computerStoppingText = 'Haus Computer is stopping. Try again in a moment.';

export async function startWorkspaceProcess(host: WorkspaceHost, start: WorkspaceStart) {
    const { agentId, path, repository } = start.target;
    const portBase = await worktreePortBase(host.dataRoot, path);
    const env = workspaceEnvironment(await readPersonEnvironment(host.person, path), {
        path,
        portBase,
    });
    await touchWorktree(path);
    if (host.live.stopping) {
        throw new Error(computerStoppingText);
    }
    const id = `wrun_${randomBytes(12).toString('base64url')}`;
    const startedAt = new Date().toISOString();
    const record = host.records.open({ ...start.owner, agentId, id, repository, startedAt });
    const output = createOutputRing();
    const heard = new Set<(text: string) => void>();
    const { child, release, root } = spawnHeld(start, env);
    let tree: TrackedProcess[] = [];
    let ending: Promise<void> | null = null;
    let refreshing: Promise<TrackedProcess[]> | null = null;
    const endTree = () => {
        ending ??= endProcessTree({ known: tree, root }, host.stopGraceMs);
        return ending;
    };
    const refresh = () => {
        if (ending !== null) {
            return Promise.resolve(tree);
        }
        refreshing ??= processTree({ known: tree, root })
            .then(async (found) => {
                tree = found;
                await record.save(found);
                return found;
            })
            .finally(() => {
                refreshing = null;
            });
        return refreshing;
    };
    const refreshes = setInterval(() => {
        refresh().catch((cause: unknown) => {
            console.error(
                `The processes of workspace command ${id} were not read: ${cause instanceof Error ? cause.message : cause}`
            );
        });
    }, host.refreshMs);
    refreshes.unref();
    for (const pipe of [child.stdout, child.stderr]) {
        pipe?.setEncoding('utf8').on('data', (text: string) => {
            output.append(text);
            for (const listener of heard) {
                listener(text);
            }
        });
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
                        `Workspace command ${id} did not end cleanly: ${cause instanceof Error ? cause.message : cause}`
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
    return {
        end,
        exited,
        id,
        onOutput: (listener: (text: string) => void) => heard.add(listener),
        output,
        portBase,
        refresh,
        startedAt,
        tree: () => tree,
    };
}

function spawnHeld(start: WorkspaceStart, env: Record<string, string>) {
    const release = holdWorktree(start.target.path);
    try {
        const startedMs = Date.now();
        const child = spawn('/bin/bash', ['-c', start.command], {
            cwd: start.target.path,
            detached: true,
            env,
            stdio: [start.owner.kind === 'run' ? 'pipe' : 'ignore', 'pipe', 'pipe'],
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

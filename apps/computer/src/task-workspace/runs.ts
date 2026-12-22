import type { WorkspaceRun } from '@haus/api';
import { readSessionGeneration } from '../repos/worktree-marker.ts';
import { serialized } from '../serialized.ts';
import type { DeclaredCommand } from './declared-commands.ts';
import { appListener, listenersOf } from './listening-ports.ts';
import { findPortClash } from './port-clash.ts';
import { createPortWatch, type PortWatch } from './port-watch.ts';
import type { RunRecord } from './run-records.ts';
import {
    startWorkspaceProcess,
    type WorkspaceHost,
    type WorkspaceProcess,
    type WorkspaceTarget,
} from './workspace-process.ts';

interface RunEntry {
    agentId: string;
    declaredPort: number | null;
    live: { path: string; process: WorkspaceProcess; watch: PortWatch } | null;
    output: () => string;
    run: WorkspaceRun;
}

const startingMs = 30_000;
const maxListed = 50;

export function createWorkspaceRuns(host: WorkspaceHost) {
    const entries = new Map<string, RunEntry>();

    function start(target: WorkspaceTarget, command: DeclaredCommand) {
        return serialized(`workspace-run:${target.path}:${command.id}`, async () => {
            const current = [...entries.values()].find(
                (entry) => entry.live?.path === target.path && entry.run.commandId === command.id
            );
            if (current?.live && current.run.state !== 'stopping') {
                return current.run;
            }
            await current?.live?.process.exited;
            const process = await startWorkspaceProcess(host, {
                command: command.command,
                owner: { commandId: command.id, kind: 'run', name: command.name },
                target,
            });
            const entry: RunEntry = {
                agentId: target.agentId,
                declaredPort: command.port,
                live: null,
                output: process.output.read,
                run: {
                    commandId: command.id,
                    endedAt: null,
                    exitCode: null,
                    id: process.id,
                    name: command.name,
                    portTaken: null,
                    ports: [],
                    repository: target.repository,
                    startedAt: process.startedAt,
                    state: 'starting',
                    url: null,
                },
            };
            const watch = createPortWatch(() => look(entry));
            entry.live = { path: target.path, process, watch };
            process.onOutput(watch.hear);
            forgetEarlier(target, command.id);
            entries.set(process.id, entry);
            void process.exited.then((exitCode) => settle(entry, exitCode)).catch(logFailure);
            host.changed(target.agentId);
            return entry.run;
        });
    }

    async function look(entry: RunEntry) {
        if (entry.live === null) {
            return 'waiting';
        }
        const { portBase, refresh } = entry.live.process;
        const listeners = await listenersOf((await refresh()).map(({ pid }) => pid));
        const known = listeners.find(({ port }) => entry.run.url === urlOf(port));
        const port =
            known && !listeners.some((listener) => listener.port === portBase)
                ? known.port
                : await appListener(listeners, { declared: entry.declaredPort, portBase });
        if (entry.live === null || entry.run.state === 'stopping') {
            return 'waiting';
        }
        const ports = listeners.map((listener) => listener.port).sort((a, b) => a - b);
        const up = ports.length > 0 || Date.now() - Date.parse(entry.run.startedAt) > startingMs;
        const changed = update(entry, {
            ports: ports.slice(0, 20),
            state: up ? 'running' : entry.run.state,
            url: port === null ? null : urlOf(port),
        });
        return port !== null && !changed ? 'found' : 'waiting';
    }

    async function settle(entry: RunEntry, exitCode: number | null) {
        const { live, run } = entry;
        if (live === null) {
            return;
        }
        live.watch.stop();
        entry.live = null;
        const byHaus = run.state === 'stopping';
        const portTaken =
            byHaus || exitCode === 0
                ? null
                : await findPortClash({
                      candidates: [entry.declaredPort, live.process.portBase].filter(
                          (port) => port !== null
                      ),
                      dataRoot: host.dataRoot,
                      ownerOf,
                      text: live.process.output.tail(200, 20_000),
                  });
        update(entry, {
            endedAt: new Date().toISOString(),
            exitCode: byHaus ? null : exitCode,
            portTaken,
            ports: [],
            state: 'exited',
            url: null,
        });
    }

    function update(entry: RunEntry, change: Partial<WorkspaceRun>) {
        const next = { ...entry.run, ...change };
        if (Bun.deepEquals(next, entry.run)) {
            return false;
        }
        entry.run = next;
        host.changed(entry.agentId);
        return true;
    }

    function ownerOf(pid: number) {
        for (const { agentId, live } of entries.values()) {
            if (live?.process.tree().some((tracked) => tracked.pid === pid)) {
                return agentId;
            }
        }
        return null;
    }

    function forgetEarlier(target: WorkspaceTarget, commandId: string) {
        for (const [id, { agentId, live, run }] of entries) {
            const same = run.repository === target.repository && run.commandId === commandId;
            if (agentId === target.agentId && live === null && same) {
                entries.delete(id);
            }
        }
    }

    async function end(entry: RunEntry) {
        const { live } = entry;
        if (live === null) {
            return;
        }
        live.watch.stop();
        update(entry, { state: 'stopping' });
        await live.process.end();
        await settle(entry, null);
    }

    function entryOf(agentId: string, runId: string) {
        const entry = entries.get(runId);
        if (entry?.agentId !== agentId) {
            throw new Error('That run is no longer listed on this Mac.');
        }
        return entry;
    }

    return {
        adopt: (record: RunRecord) => {
            entries.set(record.id, {
                agentId: record.agentId,
                declaredPort: null,
                live: null,
                output: () => 'Haus Computer restarted, which ended this run.',
                run: {
                    commandId: record.commandId,
                    endedAt: new Date().toISOString(),
                    exitCode: null,
                    id: record.id,
                    name: record.name,
                    portTaken: null,
                    ports: [],
                    repository: record.repository,
                    startedAt: record.startedAt,
                    state: 'exited',
                    url: null,
                },
            });
        },
        endAgent: async (agentId: string, through?: number) => {
            for (const entry of [...entries.values()].filter((run) => run.agentId === agentId)) {
                const path = entry.live?.path;
                const newer =
                    through !== undefined &&
                    path !== undefined &&
                    ((await readSessionGeneration(path)) ?? 0) > through;
                if (!newer) {
                    await end(entry);
                    entries.delete(entry.run.id);
                }
            }
        },
        endAll: () => Promise.all([...entries.values()].map(end)),
        list: async (agentId: string) => {
            const own = [...entries.values()].filter((entry) => entry.agentId === agentId);
            await Promise.all(own.map((entry) => entry.live?.watch.lookNow()));
            return own
                .map(({ run }) => run)
                .sort(
                    (a, b) =>
                        Number(a.state === 'exited') - Number(b.state === 'exited') ||
                        b.startedAt.localeCompare(a.startedAt)
                )
                .slice(0, maxListed);
        },
        liveAgents: () =>
            [...entries.values()].filter(({ live }) => live).map(({ agentId }) => agentId),
        output: (agentId: string, runId: string) => entryOf(agentId, runId).output(),
        start,
        stop: (agentId: string, runId: string) => end(entryOf(agentId, runId)),
    };
}
export type WorkspaceRuns = ReturnType<typeof createWorkspaceRuns>;

function urlOf(port: number) {
    return `http://localhost:${port}`;
}

function logFailure(cause: unknown) {
    console.error(
        `A workspace run was not settled: ${cause instanceof Error ? cause.message : cause}`
    );
}

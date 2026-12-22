import { join } from 'node:path';
import type { TaskWorkspaceAnswer, TaskWorkspaceOperation } from '@haus/api';
import { withAgentCleanup, withAgentUse } from '../repos/agent-use.ts';
import { type CheckoutSetup, setUpCheckout } from './checkout-setup.ts';
import { checkoutTarget, readCheckouts } from './checkouts.ts';
import { readDeclaredCommands } from './declared-commands.ts';
import { createFileSearch } from './file-search.ts';
import { installedApps, openFolder } from './installed-apps.ts';
import { endProcessTree } from './process-tree.ts';
import { createRunRecords, type RunRecord } from './run-records.ts';
import { createWorkspaceRuns } from './runs.ts';
import { createWorkspaceSetups } from './setups.ts';
import { type PersonShell, thisPersonShell } from './shell-environment.ts';
import { computerStoppingText, type WorkspaceHost } from './workspace-process.ts';

export interface TaskWorkspacesInput {
    changed: (agentId: string) => void;
    dataRoot: string;
    person?: PersonShell;
    refreshMs?: number;
    serverId: string;
    setupTimeoutMs?: number;
    stopGraceMs?: number;
}

const refreshMs = 20_000;
const setupTimeoutMs = 15 * 60_000;
const stopGraceMs = 5000;

export function createTaskWorkspaces(input: TaskWorkspacesInput) {
    const { dataRoot, serverId } = input;
    const person = input.person ?? thisPersonShell();
    const records = createRunRecords(join(dataRoot, 'servers', serverId));
    const live: WorkspaceHost['live'] = { ends: new Set(), stopping: false };
    const host = {
        changed: input.changed,
        dataRoot,
        live,
        person,
        records,
        refreshMs: input.refreshMs ?? refreshMs,
        serverId,
        setupTimeoutMs: input.setupTimeoutMs ?? setupTimeoutMs,
        stopGraceMs: input.stopGraceMs ?? stopGraceMs,
    };
    const runs = createWorkspaceRuns(host);
    const setups = createWorkspaceSetups(host);
    const searchFiles = createFileSearch();
    const recovered = recoverLost().catch((cause: unknown) => {
        console.error(
            `Workspace runs from before the restart were not all ended: ${cause instanceof Error ? cause.message : cause}`
        );
    });

    async function recoverLost() {
        const ended = await Promise.allSettled((await records.left()).map(endLost));
        const failures = ended.flatMap((end) => (end.status === 'rejected' ? [end.reason] : []));
        if (failures.length > 0) {
            throw new AggregateError(failures, failures.map(String).join('; '));
        }
    }

    async function endLost(record: RunRecord) {
        await endProcessTree({ known: record.tree, root: null }, host.stopGraceMs);
        if (record.kind === 'run') {
            runs.adopt(record);
        }
        await records.forget(record.id);
    }

    async function perform(operation: TaskWorkspaceOperation) {
        await recovered;
        if (live.stopping) {
            throw new Error(computerStoppingText);
        }
        const { agentId } = operation;
        switch (operation.kind) {
            case 'read':
                return {
                    kind: 'read',
                    workspace: {
                        apps: [...installedApps(person.home).keys()],
                        checkouts: await readCheckouts(host, agentId, setups),
                        runs: await runs.list(agentId),
                    },
                } satisfies TaskWorkspaceAnswer;
            case 'open': {
                const { path } = checkoutTarget(host, agentId, operation.repository);
                await openFolder({ app: operation.app, home: person.home, path });
                return { kind: 'open' } satisfies TaskWorkspaceAnswer;
            }
            case 'files': {
                const { path } = checkoutTarget(host, agentId, operation.repository);
                return {
                    kind: 'files',
                    paths: await searchFiles(path, operation.query),
                } satisfies TaskWorkspaceAnswer;
            }
            case 'setup':
                return await withAgentUse(agentId, async () => {
                    const target = checkoutTarget(host, agentId, operation.repository);
                    const { setup } = await readDeclaredCommands(target.path);
                    if (setup === null) {
                        throw new Error(`${operation.repository} declares no setup command.`);
                    }
                    await setups.start(target, setup);
                    return { kind: 'setup' } satisfies TaskWorkspaceAnswer;
                });
            case 'run':
                return await withAgentUse(agentId, async () => {
                    const target = checkoutTarget(host, agentId, operation.repository);
                    const { commands } = await readDeclaredCommands(target.path);
                    const command = commands.find(({ id }) => id === operation.commandId);
                    if (!command) {
                        throw new Error(`${operation.repository} no longer declares that command.`);
                    }
                    const run = await runs.start(target, command);
                    return { kind: 'run', run } satisfies TaskWorkspaceAnswer;
                });
            case 'stop':
                await runs.stop(agentId, operation.runId);
                return { kind: 'stop' } satisfies TaskWorkspaceAnswer;
            case 'output':
                return {
                    kind: 'output',
                    text: runs.output(agentId, operation.runId),
                } satisfies TaskWorkspaceAnswer;
            default: {
                const exhaustive: never = operation;
                return exhaustive;
            }
        }
    }

    return {
        announceLive: () => {
            for (const agentId of new Set([...runs.liveAgents(), ...setups.liveAgents()])) {
                input.changed(agentId);
            }
        },
        answer: async (operation: TaskWorkspaceOperation) => {
            try {
                return await perform(operation);
            } catch (cause) {
                const message = cause instanceof Error ? cause.message : String(cause);
                return {
                    error: message.trim().slice(0, 500) || 'The workspace request failed.',
                    kind: 'failed',
                } satisfies TaskWorkspaceAnswer;
            }
        },
        close: async () => {
            live.stopping = true;
            await recovered;
            await Promise.all([runs.endAll(), setups.endAll()]);
            await Promise.all([...live.ends].map((end) => end()));
        },
        setUpCheckout: async (checkout: CheckoutSetup) => {
            await recovered;
            try {
                return await setUpCheckout(setups, checkout);
            } catch (cause) {
                return `Haus could not read or run the repo's setup: ${cause instanceof Error ? cause.message : cause}`;
            }
        },
        stopAgent: async (agentId: string, through?: number) => {
            await recovered;
            await withAgentCleanup(agentId, async () => {
                await Promise.all([
                    runs.endAgent(agentId, through),
                    setups.endAgent(agentId, through),
                ]);
            });
        },
    };
}
export type TaskWorkspaces = ReturnType<typeof createTaskWorkspaces>;

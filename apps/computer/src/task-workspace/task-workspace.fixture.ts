import { afterEach } from 'bun:test';
import { mkdir, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import {
    type TaskWorkspace,
    type TaskWorkspaceOperation,
    taskWorkspaceAnswerSchema,
    type WorkspaceRun,
} from '@haus/api';
import { checkoutAgentWorktree } from '../repos/agent-worktrees.ts';
import { githubAppGit } from '../repos/github-git.ts';
import { git, registerRepoFixture } from '../repos/repo.fixture.ts';
import { createTaskWorkspaces, type TaskWorkspaces } from './task-workspaces.ts';

export const repository = 'acme/app';

export function registerWorkspaceFixture() {
    const repos = registerRepoFixture();
    const open: TaskWorkspaces[] = [];
    afterEach(async () => {
        for (const workspaces of open.splice(0)) {
            await workspaces.close();
        }
    });
    return async (files: Record<string, string>) => {
        const fixture = repos();
        const seed = join(fixture.root, 'seed');
        for (const [file, text] of Object.entries(files)) {
            await mkdir(dirname(join(seed, file)), { recursive: true });
            await writeFile(join(seed, file), text);
        }
        git(seed, 'add', '--all');
        git(seed, 'commit', '--quiet', '--allow-empty', '-m', 'app');
        git(seed, 'push', '--quiet', fixture.remote, 'main');
        const folder = fixture.folder();
        const home = join(fixture.root, 'home');
        await mkdir(home);
        await writeFile(
            join(home, '.bash_profile'),
            `export PATH="${dirname(process.execPath)}:$PATH"\nexport PERSON_SETTING=yes\n`
        );
        const person = { home, shell: '/bin/bash' };
        const scope = { dataRoot: fixture.dataRoot, serverId: 'srv_1' };

        const start = (
            limits: { refreshMs?: number; setupTimeoutMs?: number; stopGraceMs?: number } = {}
        ) => {
            const waiting = new Set<() => void>();
            const announced: string[] = [];
            const workspaces = createTaskWorkspaces({
                ...scope,
                changed: (agentId) => {
                    announced.push(agentId);
                    for (const wake of [...waiting]) {
                        wake();
                    }
                },
                person,
                ...limits,
            });
            open.push(workspaces);
            const ask = async (operation: TaskWorkspaceOperation) =>
                taskWorkspaceAnswerSchema.parse(await workspaces.answer(operation));
            const read = async (agentId = 'agt_alpha') => {
                const answer = await ask({ agentId, kind: 'read' });
                if (answer.kind !== 'read') {
                    throw new Error(JSON.stringify(answer));
                }
                return answer.workspace;
            };
            const until = async (
                reached: (workspace: TaskWorkspace) => boolean,
                agentId = 'agt_alpha'
            ) => {
                for (;;) {
                    const next = Promise.withResolvers<void>();
                    waiting.add(next.resolve);
                    const workspace = await read(agentId);
                    if (reached(workspace)) {
                        waiting.delete(next.resolve);
                        return workspace;
                    }
                    await next.promise;
                    waiting.delete(next.resolve);
                }
            };
            return {
                announced,
                answer: ask,
                output: async (runId: string, agentId = 'agt_alpha') => {
                    const answer = await ask({ agentId, kind: 'output', runId });
                    return answer.kind === 'output' ? answer.text : JSON.stringify(answer);
                },
                read,
                run: async (commandId: string, agentId = 'agt_alpha') => {
                    const answer = await ask({
                        agentId,
                        commandId,
                        kind: 'run',
                        repository,
                    });
                    if (answer.kind !== 'run') {
                        throw new Error(JSON.stringify(answer));
                    }
                    return answer.run;
                },
                until,
                untilRun: async (
                    runId: string,
                    reached: (run: WorkspaceRun) => boolean,
                    agentId = 'agt_alpha'
                ) => {
                    const { runs } = await until(
                        (workspace) =>
                            workspace.runs.some((run) => run.id === runId && reached(run)),
                        agentId
                    );
                    const found = runs.find((run) => run.id === runId);
                    if (!found) {
                        throw new Error(`Run ${runId} is not listed.`);
                    }
                    return found;
                },
                workspaces,
            };
        };

        return {
            ...fixture,
            checkout: (agentId = 'agt_alpha', sessionGeneration = 1) =>
                checkoutAgentWorktree({
                    ...scope,
                    agentId,
                    folder,
                    git: githubAppGit(scope.dataRoot, scope.serverId, {
                        access: 'write',
                        invocationId: 'inv_checkout',
                    }),
                    ref: null,
                    repository,
                    session: {
                        kind: 'task',
                        shortId: agentId === 'agt_alpha' ? 'k3mq7xta' : 'b7wq2ncd',
                        title: 'Fix it',
                    },
                    sessionGeneration,
                }),
            folder,
            start,
        };
    };
}

export function isAlive(pid: number) {
    try {
        process.kill(pid, 0);
        return true;
    } catch {
        return false;
    }
}

export async function freePort() {
    const server = Bun.serve({ fetch: () => new Response(null), port: 0 });
    const { port } = server;
    await server.stop(true);
    if (port === undefined) {
        throw new Error('No free port.');
    }
    return port;
}

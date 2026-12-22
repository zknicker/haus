import type { WorkspaceCheckout, WorkspaceRun } from '@haus/api';

export const repository = 'haus/haus';

export const checkout: WorkspaceCheckout = {
    additions: 12,
    baseRef: 'origin/main',
    branch: 'haus/k3mq7xta-fix-it',
    changedFiles: 3,
    commands: [{ command: 'bun run dev', id: 'conductor:Run', name: 'Run', source: 'conductor' }],
    deletions: 4,
    path: '/Users/ada/.haus/computer/servers/srv/worktrees/agt/haus/haus',
    portBase: 13_000,
    problems: [],
    repository,
    setup: { endedAt: '2026-12-22T12:00:00.000Z', state: 'done' },
    uncommitted: true,
};

export const run: WorkspaceRun = {
    commandId: 'conductor:Run',
    endedAt: null,
    exitCode: null,
    id: 'wsr_1',
    name: 'Run',
    portTaken: null,
    ports: [13_000],
    repository,
    startedAt: '2026-12-22T12:01:00.000Z',
    state: 'running',
    url: 'http://localhost:13000',
};

export function exitedOn(port: number, agentId: string | null, id: string) {
    return {
        ...run,
        endedAt: '2026-12-22T12:02:00.000Z',
        exitCode: 1,
        id,
        portTaken: { holder: { agentId, command: 'node', pid: 41 }, port },
        ports: [],
        state: 'exited',
        url: null,
    } satisfies WorkspaceRun;
}

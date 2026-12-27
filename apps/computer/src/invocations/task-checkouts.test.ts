import { expect, test } from 'bun:test';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { InvocationOperation, ReportedCheckout } from '@haus/api';
import { removeArchivedWorktrees } from '../repos/agent-worktrees.ts';
import { git, registerRepoFixture } from '../repos/repo.fixture.ts';
import { handlerInput } from './handler-host.test-support.ts';
import { createInvocationHandler } from './handler.ts';

const repos = registerRepoFixture();
const alpha = 'agt_alpha';
const beta = 'agt_beta';

test('a Task lists its repo and branch, and follows the branch as commands change it', async () => {
    const fixture = repos();
    const computer = await startComputer(fixture.dataRoot);
    await computer.checkOut(alpha, fixture.folder());
    expect(await computer.reported(1)).toEqual([on(alpha, 'haus/agt_alpha/app')]);

    await computer.bash(alpha, 'switch --quiet --create fix/login');
    expect(await computer.reported(2)).toEqual([on(alpha, 'fix/login')]);

    await computer.bash(alpha, 'status --short');
    await computer.bash(alpha, 'checkout --quiet --detach');
    expect(await computer.reported(3)).toEqual([on(alpha, null)]);
});

test('each Task has its own checkouts, and an archived Task has none', async () => {
    const fixture = repos();
    const computer = await startComputer(fixture.dataRoot);
    const folder = fixture.folder();
    await computer.checkOut(alpha, folder);
    await computer.reported(1);
    await computer.checkOut(beta, folder);
    expect(await computer.reported(2)).toEqual([
        on(alpha, 'haus/agt_alpha/app'),
        on(beta, 'haus/agt_beta/app'),
    ]);

    computer.handler.receive({ agentId: alpha, generation: 2, type: 'task-archive' });
    expect(await computer.reported(3)).toEqual([on(beta, 'haus/agt_beta/app')]);
});

test('a reconnect sends the list again, and a new daemon sends it even when it is empty', async () => {
    const fixture = repos();
    const first = await startComputer(fixture.dataRoot);
    await first.handler.connected();
    expect(await first.reported(1)).toEqual([]);

    await first.checkOut(alpha, fixture.folder());
    const checkouts = await first.reported(2);
    await first.handler.connected();
    expect(await first.reported(3)).toEqual(checkouts);

    const second = await startComputer(fixture.dataRoot);
    await second.handler.connected();
    expect(await second.reported(1)).toEqual(checkouts);
});

test('a list the Server did not get is sent until it does', async () => {
    const fixture = repos();
    const computer = await startComputer(fixture.dataRoot, { lost: 2 });
    await computer.checkOut(alpha, fixture.folder());

    expect(await computer.reported(1)).toEqual([on(alpha, 'haus/agt_alpha/app')]);
});

test('a repo that keeps its refs in a reftable shows its branch too', async () => {
    const fixture = repos();
    const folder = fixture.folder();
    git(folder, 'refs', 'migrate', '--ref-format=reftable');
    const computer = await startComputer(fixture.dataRoot);
    await computer.checkOut(alpha, folder);
    expect(await computer.reported(1)).toEqual([on(alpha, 'haus/agt_alpha/app')]);

    await computer.bash(alpha, 'checkout --quiet --detach');
    expect(await computer.reported(2)).toEqual([on(alpha, null)]);
});

function on(agentId: string, branch: string | null) {
    return { agentId, branch, repo: 'acme/app' };
}

async function startComputer(dataRoot: string, { lost } = { lost: 0 }) {
    const serverRoot = join(dataRoot, 'servers', 'srv_1');
    const agentsRoot = join(serverRoot, 'agents');
    await mkdir(agentsRoot, { recursive: true });
    const reports: ReportedCheckout[][] = [];
    let lostReports = 0;
    let wake = Promise.withResolvers<void>();
    const handler = await createInvocationHandler({
        ...handlerInput(agentsRoot, []),
        lookEveryMs: 50,
        releaseWorktrees: (agentId, generation) =>
            removeArchivedWorktrees({ agentId, dataRoot, generation, serverId: 'srv_1' }),
        send: (frame) => {
            if (frame.type !== 'task-checkouts') {
                return true;
            }
            if (lostReports < lost) {
                lostReports += 1;
                return false;
            }
            reports.push(frame.checkouts);
            wake.resolve();
            wake = Promise.withResolvers<void>();
            return true;
        },
    });

    async function run(agentId: string, operation: InvocationOperation) {
        const invocationId = `inv_${crypto.randomUUID()}`;
        handler.receive({
            agentId,
            invocationId,
            notAfter: '2999-01-01T00:00:00.000Z',
            operation,
            runId: 'run_1',
            sessionGeneration: 1,
            startRepo: null,
            timeoutMs: 30_000,
            type: 'invoke',
        });
        await handler.settled();
    }

    return {
        bash: (agentId: string, args: string) =>
            run(agentId, {
                command: `git -C ${join(serverRoot, 'worktrees', agentId, 'acme', 'app')} ${args}`,
                kind: 'bash',
            }),
        checkOut: (agentId: string, folder: string) =>
            run(agentId, {
                kind: 'repo-checkout',
                ref: null,
                repository: 'acme/app',
                session: { kind: 'captain' },
                source: { kind: 'folder', path: folder },
            }),
        handler,
        reported: async (count: number) => {
            while (reports.length < count) {
                await wake.promise;
            }
            return reports[count - 1];
        },
    };
}

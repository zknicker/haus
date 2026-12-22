import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { mkdir } from 'node:fs/promises';
import { join } from 'node:path';
import type { InvokeResult, RepoCheckoutSession } from '@haus/api';
import { handlerInput } from '../invocations/handler-host.test-support.ts';
import { createInvocationHandler } from '../invocations/handler.ts';
import { createRepoCheckoutRunner } from '../invocations/repo-checkout.ts';
import { registerWorkspaceFixture, repository } from './task-workspace.fixture.ts';
import type { TaskWorkspaces } from './task-workspaces.ts';

const workspaceWith = registerWorkspaceFixture();
const taskSession: RepoCheckoutSession = {
    kind: 'task',
    shortId: 'k3mq7xta',
    title: 'Fix it',
};

test('a Task checkout runs setup once, before it answers, and the receipt says so', async () => {
    const fixture = await workspaceWith({
        'conductor.json': JSON.stringify({
            scripts: { setup: 'echo "$PERSON_SETTING $HAUS_PORT" >> setup.log' },
        }),
    });
    const mac = fixture.start();
    const checkOut = await checkouts(fixture, mac.workspaces);
    const made = await checkOut('inv_1', taskSession);
    const again = await checkOut('inv_2', taskSession);
    const [checkout] = (await mac.read()).checkouts;
    const log = await Bun.file(join(checkout?.path ?? '', 'setup.log')).text();

    expect(made).toMatch(
        /\nHaus ran the setup in conductor\.json there, and it finished in \d+ s\.$/u
    );
    expect(again).toStartWith('Reused the worktree ');
    expect(again).toEndWith('\nHaus already ran the setup in conductor.json there.');
    expect(checkout?.setup).toEqual({ endedAt: expect.any(String), state: 'done' });
    expect(log).toBe(`yes ${checkout?.portBase}\n`);
});

test('a failed setup leaves its last lines in the receipt and does not fail the checkout', async () => {
    const fixture = await workspaceWith({
        'conductor.json': JSON.stringify({
            scripts: { setup: 'echo resolving; echo "no such package" >&2; exit 3' },
        }),
    });
    const mac = fixture.start();
    const checkOut = await checkouts(fixture, mac.workspaces);
    const text =
        'Haus ran the setup in conductor.json there, and it failed with exit code 3, so dependencies may be missing. Its last lines:\nresolving\nno such package';

    expect(await checkOut('inv_1', taskSession)).toEndWith(text);
    expect(await checkOut('inv_2', taskSession)).toEndWith(text);
    expect((await mac.read()).checkouts[0]?.setup).toEqual({
        endedAt: expect.any(String),
        exitCode: 3,
        state: 'failed',
        tail: 'resolving\nno such package',
    });
});

test('a setup that outlasts the checkout keeps going, and the next checkout waits for it', async () => {
    const fixture = await workspaceWith({
        'conductor.json': JSON.stringify({
            scripts: {
                setup: 'until grep -q 2 "$(git rev-parse --git-dir)/haus-session-generation"; do sleep 0.05; done; sleep 1',
            },
        }),
    });
    const mac = fixture.start();
    const checkOut = await checkouts(fixture, mac.workspaces);
    const first = await checkOut('inv_1', taskSession, { timeoutMs: 7000 });
    const [checkout] = (await mac.read()).checkouts;
    const second = await checkOut('inv_2', taskSession, { sessionGeneration: 2 });

    expect(first).toEndWith(
        'Haus is still running the setup in conductor.json there, so dependencies may be missing for now. `haus repo checkout acme/app` waits for it and shows how it ended.'
    );
    expect(checkout?.setup.state).toBe('running');
    expect(second).toMatch(/and it finished in \d+ s\.$/u);
});

test('a setup that never ends is stopped at its time limit', async () => {
    const fixture = await workspaceWith({
        'conductor.json': JSON.stringify({ scripts: { setup: 'echo waiting; sleep 600' } }),
    });
    const mac = fixture.start({ setupTimeoutMs: 500 });
    const checkOut = await checkouts(fixture, mac.workspaces);

    expect(await checkOut('inv_1', taskSession)).toEndWith(
        'there, and it did not finish, so dependencies may be missing. Its last lines:\nwaiting\nHaus stopped setup after 1 minute.'
    );
});

test('a setup whose record cannot be written still ends, and says how', async () => {
    const fixture = await workspaceWith({
        'conductor.json': JSON.stringify({
            scripts: {
                setup: 'cd "$(git rev-parse --git-dir)"; until [ -f haus-setup.json ]; do sleep 0.05; done; rm haus-setup.json; mkdir haus-setup.json',
            },
        }),
    });
    await fixture.checkout();
    const mac = fixture.start();
    await mac.answer({ agentId: 'agt_alpha', kind: 'setup', repository });
    const { checkouts } = await mac.until(
        ({ checkouts: [checkout] }) => checkout?.setup.state !== 'running'
    );

    expect(checkouts[0]?.setup).toEqual({ endedAt: expect.any(String), state: 'done' });
});

test('a reconnect names a Task whose setup is running, so a missed archive still ends it', async () => {
    const fixture = await workspaceWith({
        'conductor.json': JSON.stringify({ scripts: { setup: 'sleep 600' } }),
    });
    await fixture.checkout();
    const mac = fixture.start();
    const named = () => {
        mac.announced.splice(0);
        mac.workspaces.announceLive();
        return mac.announced.splice(0);
    };
    await mac.answer({ agentId: 'agt_alpha', kind: 'setup', repository });
    const whileRunning = named();
    await mac.workspaces.stopAgent('agt_alpha', 1);

    expect(whileRunning).toEqual(['agt_alpha']);
    expect(named()).toEqual([]);
    expect((await mac.read()).checkouts[0]?.setup.state).toBe('failed');
});

test('setup runs again by hand, and a Captain checkout does not run it', async () => {
    const fixture = await workspaceWith({
        'conductor.json': JSON.stringify({ scripts: { setup: 'touch ready' } }),
    });
    const mac = fixture.start();
    const checkOut = await checkouts(fixture, mac.workspaces);
    const made = await checkOut('inv_1', { kind: 'captain' });
    const before = (await mac.read()).checkouts[0];
    const ready = join(before?.path ?? '', 'ready');

    expect(made).not.toContain('setup');
    expect(before?.setup).toEqual({ command: 'touch ready', state: 'not-run' });
    expect(existsSync(ready)).toBe(false);
    expect(await mac.answer({ agentId: 'agt_alpha', kind: 'setup', repository })).toEqual({
        kind: 'setup',
    });
    await mac.until(({ checkouts: [checkout] }) => checkout?.setup.state === 'done');
    expect(existsSync(ready)).toBe(true);
});

async function checkouts(
    fixture: { dataRoot: string; folder: string },
    workspaces: TaskWorkspaces
) {
    const agentsRoot = join(fixture.dataRoot, 'servers', 'srv_1', 'agents');
    await mkdir(agentsRoot, { recursive: true });
    const frames: unknown[] = [];
    const input = handlerInput(agentsRoot, frames);
    const handler = await createInvocationHandler({
        ...input,
        runners: {
            ...input.runners,
            'repo-checkout': createRepoCheckoutRunner(agentsRoot, workspaces),
        },
    });
    return async (
        invocationId: string,
        session: RepoCheckoutSession,
        call: { sessionGeneration?: number; timeoutMs?: number } = {}
    ) => {
        handler.receive({
            agentId: 'agt_alpha',
            invocationId,
            notAfter: '2999-01-01T00:00:00.000Z',
            operation: {
                kind: 'repo-checkout',
                ref: null,
                repository,
                session,
                source: { kind: 'folder', path: fixture.folder },
            },
            runId: `run_${invocationId}`,
            sessionGeneration: call.sessionGeneration ?? 1,
            timeoutMs: call.timeoutMs ?? 30_000,
            type: 'invoke',
        });
        await handler.settled();
        const result = frames.find(
            (frame): frame is InvokeResult =>
                (frame as InvokeResult).type === 'invoke-result' &&
                (frame as InvokeResult).invocationId === invocationId
        );
        expect(result?.outcome).toBe('completed');
        return result?.output.kind === 'text' ? result.output.text : '';
    };
}

import { expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { InvokeResult, RepoCheckoutSession } from '@haus/api';
import { handlerInput } from '../invocations/handler-host.test-support.ts';
import { createInvocationHandler } from '../invocations/handler.ts';
import { createRepoCheckoutRunner } from '../invocations/repo-checkout.ts';
import { registerSetupFixture, repository, setupOf } from './checkout-setup.fixture.ts';
import type { CheckoutSetups } from './checkout-setups.ts';

const repoWith = registerSetupFixture();
const taskSession: RepoCheckoutSession = {
    kind: 'task',
    shortId: 'k3mq7xta',
    title: 'Fix it',
};

test('a Task checkout runs setup once, before it answers, and the receipt says so', async () => {
    const fixture = await repoWith({
        'conductor.json': JSON.stringify({
            scripts: { setup: 'echo "$PERSON_SETTING" >> "$CONDUCTOR_WORKSPACE_PATH/setup.log"' },
        }),
    });
    const checkOut = await checkouts(fixture, fixture.start());
    const made = await checkOut('inv_1', taskSession);
    const again = await checkOut('inv_2', taskSession);
    const { path } = await fixture.checkout();
    const log = await Bun.file(join(path, 'setup.log')).text();

    expect(made).toMatch(
        /\nHaus ran the setup in conductor\.json there, and it finished in \d+ s\.$/u
    );
    expect(again).toStartWith('Reused the worktree ');
    expect(again).toEndWith('\nHaus already ran the setup in conductor.json there.');
    expect(log).toBe('yes\n');
});

test('a failed setup leaves its last lines in the receipt and does not fail the checkout', async () => {
    const fixture = await repoWith({
        'conductor.json': JSON.stringify({
            scripts: { setup: 'echo resolving; echo "no such package" >&2; exit 3' },
        }),
    });
    const checkOut = await checkouts(fixture, fixture.start());
    const text =
        'Haus ran the setup in conductor.json there, and it failed with exit code 3, so dependencies may be missing. Its last lines:\nresolving\nno such package';

    expect(await checkOut('inv_1', taskSession)).toEndWith(text);
    expect(await checkOut('inv_2', taskSession)).toEndWith(text);
});

test('a setup that outlasts the checkout keeps going, and the next checkout waits for it', async () => {
    const fixture = await repoWith({
        'conductor.json': JSON.stringify({
            scripts: {
                setup: 'until grep -q 2 "$(git rev-parse --git-dir)/haus-session-generation"; do sleep 0.05; done; sleep 1',
            },
        }),
    });
    const checkOut = await checkouts(fixture, fixture.start());
    const first = await checkOut('inv_1', taskSession, { timeoutMs: 7000 });
    const second = await checkOut('inv_2', taskSession, { sessionGeneration: 2 });

    expect(first).toEndWith(
        'Haus is still running the setup in conductor.json there, so dependencies may be missing for now. `haus repo checkout acme/app` waits for it and shows how it ended.'
    );
    expect(second).toMatch(/and it finished in \d+ s\.$/u);
});

test('a setup that never ends is stopped at its time limit', async () => {
    const fixture = await repoWith({
        'conductor.json': JSON.stringify({ scripts: { setup: 'echo waiting; sleep 600' } }),
    });
    const checkOut = await checkouts(fixture, fixture.start({ setupTimeoutMs: 500 }));

    expect(await checkOut('inv_1', taskSession)).toEndWith(
        'there, and it did not finish, so dependencies may be missing. Its last lines:\nwaiting\nHaus stopped setup after 1 minute.'
    );
});

test('a setup whose record cannot be written still ends, and says how', async () => {
    const fixture = await repoWith({
        'conductor.json': JSON.stringify({
            scripts: {
                setup: 'cd "$(git rev-parse --git-dir)"; until [ -f haus-setup.json ]; do sleep 0.05; done; rm haus-setup.json; mkdir haus-setup.json',
            },
        }),
    });
    const target = await fixture.checkout();
    const setups = fixture.start();
    const made = await setups.setUp(setupOf(target));
    const again = await setups.setUp({ ...setupOf(target), created: false });

    expect(made).toMatch(/and it finished in \d+ s\.$/u);
    expect(again).toBe('Haus already ran the setup in conductor.json there.');
});

test('stopping a Task ends its setup and leaves the one of another Task', async () => {
    const fixture = await repoWith({
        'conductor.json': JSON.stringify({
            scripts: {
                setup: 'until [ -f "$(git rev-parse --git-dir)/haus-setup.json" ]; do sleep 0.05; done; touch started; until [ -f go ]; do sleep 0.05; done',
            },
        }),
    });
    const [alpha, beta] = [await fixture.checkout('agt_alpha'), await fixture.checkout('agt_beta')];
    const setups = fixture.start();
    const ended = [alpha, beta].map((target) => setups.setUp(setupOf(target)));
    await Promise.all([alpha, beta].map(({ path }) => written(join(path, 'started'))));
    await setups.stopAgent('agt_alpha', 1);
    await writeFile(join(beta.path, 'go'), '');

    expect(await ended[0]).toEndWith('Haus stopped setup when it stopped this Task.');
    expect(await ended[1]).toMatch(/and it finished in \d+ s\.$/u);
});

test('a Captain checkout does not run the setup', async () => {
    const fixture = await repoWith({
        'conductor.json': JSON.stringify({ scripts: { setup: 'touch ready' } }),
    });
    const checkOut = await checkouts(fixture, fixture.start());

    expect(await checkOut('inv_1', { kind: 'captain' })).not.toContain('setup');
    expect(existsSync(join((await fixture.checkout()).path, 'ready'))).toBe(false);
});

async function written(path: string) {
    while (!existsSync(path)) {
        await Bun.sleep(20);
    }
}

async function checkouts(fixture: { dataRoot: string; folder: string }, setups: CheckoutSetups) {
    const agentsRoot = join(fixture.dataRoot, 'servers', 'srv_1', 'agents');
    await mkdir(agentsRoot, { recursive: true });
    const frames: unknown[] = [];
    const input = handlerInput(agentsRoot, frames);
    const handler = await createInvocationHandler({
        ...input,
        runners: {
            ...input.runners,
            'repo-checkout': createRepoCheckoutRunner(agentsRoot, setups),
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
            startRepo: null,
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

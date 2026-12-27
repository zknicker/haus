import { expect, test } from 'bun:test';
import { mkdir, readFile, realpath, utimes } from 'node:fs/promises';
import { join } from 'node:path';
import type { InvocationOperation, InvokeResult } from '@haus/api';
import { registerRepoFixture } from '../repos/repo.fixture.ts';
import { lastUseMs, worktreeGitDirs } from '../repos/worktree-marker.ts';
import { handlerInput } from './handler-host.test-support.ts';
import { createInvocationHandler } from './handler.ts';

const repos = registerRepoFixture();

test('a repo-checkout invocation makes the worktree, and a file read inside it counts as a use', async () => {
    const fixture = repos();
    const folder = fixture.folder();
    const run = await invoker(fixture.dataRoot);
    const path = worktree(fixture.dataRoot, 'agt_alpha');

    const made = await run('inv-1', {
        kind: 'repo-checkout',
        ref: null,
        repository: 'acme/app',
        session: { kind: 'captain' },
        source: { kind: 'folder', path: folder },
    });
    const sourceless = await run('inv-2', {
        kind: 'repo-checkout',
        ref: null,
        repository: 'acme/app',
    });
    const sessionless = await run('inv-4', {
        kind: 'repo-checkout',
        ref: null,
        repository: 'acme/app',
        source: { kind: 'folder', path: folder },
    });
    const admin = (await worktreeGitDirs(path))?.admin ?? '';
    const old = new Date(Date.now() - 86_400_000);
    for (const file of ['haus-worktree.json', 'index']) {
        await utimes(join(admin, file), old, old);
    }
    await run('inv-3', { kind: 'file-read', maxBytes: 1000, path: join(path, '.git') });

    expect(made?.outcome).toBe('completed');
    expect(made?.output).toEqual({
        kind: 'text',
        text: expect.stringContaining(`Made the worktree ${path} on haus/agt_alpha/app`),
    });
    expect(made?.repoClone).toBeUndefined();
    expect(sourceless?.outcome).toBe('failed');
    expect(sourceless?.output).toEqual({
        kind: 'text',
        text: 'Haus Server sent no folder or clone for acme/app. Update Haus Server and Haus Computer, then check out again.',
    });
    expect(sessionless?.output).toEqual({
        kind: 'text',
        text: 'Haus Server sent no session for the checkout of acme/app. Update Haus Server and Haus Computer, then check out again.',
    });
    expect((await lastUseMs(path)) ?? 0).toBeGreaterThan(Date.now() - 60_000);
});

test('a clone checkout clones into the Repos folder once, reports the clone, and the next reuses it', async () => {
    const fixture = repos();
    fixture.routeGithubClones();
    const run = await invoker(fixture.dataRoot);
    const reposFolder = join(fixture.root, 'volumes', 'repos');
    const clone = { path: join(reposFolder, 'acme', 'app'), repository: 'acme/app' };
    const operation = {
        kind: 'repo-checkout',
        ref: null,
        repository: 'acme/app',
        session: { kind: 'captain' },
        source: { kind: 'clone', reposFolder },
    } satisfies InvocationOperation;

    const [alpha, beta] = await Promise.all([
        run('inv-a', operation, 'agt_alpha'),
        run('inv-b', operation, 'agt_beta'),
    ]);
    const defaulted = await run(
        'inv-c',
        { ...operation, repository: 'acme/gone', source: { kind: 'clone', reposFolder: null } },
        'agt_alpha'
    );

    expect(alpha).toMatchObject({ outcome: 'completed', repoClone: clone });
    expect(beta).toMatchObject({ outcome: 'completed', repoClone: clone });
    expect(alpha?.output).toEqual({
        kind: 'text',
        text: expect.stringContaining(
            `Made the worktree ${worktree(fixture.dataRoot, 'agt_alpha')}`
        ),
    });
    expect(defaulted?.outcome).toBe('failed');
    expect(defaulted?.repoClone).toBeUndefined();
    expect(defaulted?.output).toEqual({
        kind: 'text',
        text: expect.stringContaining('Could not clone acme/gone as the Haus GitHub App:'),
    });
});

test("a Task's calls start in the worktree of its starting repo once it exists", async () => {
    const fixture = repos();
    const folder = fixture.folder();
    const run = await invoker(fixture.dataRoot);
    const call = (id: string, operation: InvocationOperation) =>
        run(id, operation, 'agt_alpha', 'Acme/App');
    const pwd = { command: 'pwd -P', kind: 'bash' } satisfies InvocationOperation;
    const path = worktree(fixture.dataRoot, 'agt_alpha');

    const before = await call('inv-before', pwd);
    const receipt = await call('inv-checkout', {
        kind: 'repo-checkout',
        ref: null,
        repository: 'acme/app',
        session: { kind: 'task', shortId: 'k3mq7xta', title: 'Fix it' },
        source: { kind: 'folder', path: folder },
    });
    const after = await call('inv-after', pwd);
    const other = await run('inv-other', pwd, 'agt_alpha', null);
    const admin = (await worktreeGitDirs(path))?.admin ?? '';
    const old = new Date(Date.now() - 86_400_000);
    for (const file of ['haus-worktree.json', 'index']) {
        await utimes(join(admin, file), old, old);
    }
    await call('inv-used', pwd);
    const usedAt = await lastUseMs(path);
    const written = await call('inv-write', {
        edit: { command: 'create', file_text: 'hello', path: 'note.txt' },
        kind: 'edit',
    });

    expect(textOf(before)).toEndWith('/agents/agt_alpha/workspace');
    expect(textOf(receipt)).toContain('It is your working directory.');
    expect(textOf(receipt)).not.toContain('Run `cd');
    expect(textOf(after)).toBe(await realpath(path));
    expect(usedAt ?? 0).toBeGreaterThan(Date.now() - 60_000);
    expect(textOf(other)).toEndWith('/agents/agt_alpha/workspace');
    expect(written?.outcome).toBe('completed');
    expect(await readFile(join(path, 'note.txt'), 'utf8')).toBe('hello');
});

function textOf(result: InvokeResult | undefined) {
    return result?.output.kind === 'text' ? result.output.text.trim() : '';
}

async function invoker(dataRoot: string) {
    const agentsRoot = join(dataRoot, 'servers', 'srv_1', 'agents');
    await mkdir(agentsRoot, { recursive: true });
    const frames: unknown[] = [];
    const handler = await createInvocationHandler(handlerInput(agentsRoot, frames));
    return async (
        invocationId: string,
        operation: InvocationOperation,
        agentId = 'agt_alpha',
        startRepo: string | null = null
    ) => {
        handler.receive({
            agentId,
            invocationId,
            notAfter: '2999-01-01T00:00:00.000Z',
            operation,
            runId: `run-${invocationId}`,
            sessionGeneration: 1,
            startRepo,
            timeoutMs: 30_000,
            type: 'invoke',
        });
        await handler.settled();
        return frames.find(
            (frame): frame is InvokeResult =>
                (frame as InvokeResult).type === 'invoke-result' &&
                (frame as InvokeResult).invocationId === invocationId
        );
    };
}

function worktree(dataRoot: string, agentId: string) {
    return join(dataRoot, 'servers', 'srv_1', 'worktrees', agentId, 'acme', 'app');
}

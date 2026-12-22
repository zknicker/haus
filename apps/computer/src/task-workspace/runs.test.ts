import { describe, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { agentWorktreeIdleMs } from '@haus/api';
import { pruneIdleAgentWorktrees } from '../repos/agent-worktrees.ts';
import { lastUseMs } from '../repos/worktree-marker.ts';
import { freePort, isAlive, registerWorkspaceFixture } from './task-workspace.fixture.ts';

const workspaceWith = registerWorkspaceFixture();

const page = "new Response('<h1>hi</h1>', { headers: { 'content-type': 'text/html' } })";
const webServer = `Bun.serve({ fetch: () => ${page}, port: Number(process.env.PORT) });`;

describe('a run in a Task worktree', () => {
    test('is found at its assigned port, and stopping it ends everything it started', async () => {
        const fixture = await workspaceWith({
            'conductor.json': JSON.stringify({ scripts: { run: 'bun parent.ts' } }),
            'parent.ts': [
                "import { spawn } from 'node:child_process';",
                "const args = ['-c', 'trap \"\" TERM; while :; do sleep 1; done'];",
                "const child = spawn('/bin/bash', args, { detached: true, stdio: 'inherit' });",
                "console.log('grandchild=' + child.pid);",
                webServer,
            ].join('\n'),
        });
        await fixture.checkout();
        const mac = fixture.start({ stopGraceMs: 500 });
        const started = await mac.run('conductor:Run');
        const [checkout] = (await mac.read()).checkouts;
        const running = await mac.untilRun(started.id, (run) => run.url !== null);

        expect(started).toMatchObject({ endedAt: null, name: 'Run', state: 'starting', url: null });
        expect(running).toMatchObject({
            ports: [checkout?.portBase],
            state: 'running',
            url: `http://localhost:${checkout?.portBase}`,
        });
        expect(await (await fetch(running.url ?? '')).text()).toBe('<h1>hi</h1>');
        expect((await mac.run('conductor:Run')).id).toBe(started.id);

        const grandchild = Number(/grandchild=(\d+)/u.exec(await mac.output(started.id))?.[1]);
        expect(isAlive(grandchild)).toBe(true);
        expect(await mac.answer({ agentId: 'agt_alpha', kind: 'stop', runId: started.id })).toEqual(
            { kind: 'stop' }
        );
        expect(isAlive(grandchild)).toBe(false);
        expect((await mac.read()).runs).toMatchObject([
            { exitCode: null, id: started.id, ports: [], state: 'exited', url: null },
        ]);
        await expect(fetch(running.url ?? '')).rejects.toThrow();
    });

    test('that pins its own ports is found at the one that answers with a page', async () => {
        const [api, web] = [await freePort(), await freePort()];
        const fixture = await workspaceWith({
            '.claude/launch.json': JSON.stringify({
                configurations: [
                    { name: 'web', runtimeArgs: ['pinned.ts'], runtimeExecutable: 'bun' },
                ],
            }),
            'pinned.ts': [
                `Bun.serve({ fetch: () => Response.json({ ok: true }), port: ${api} });`,
                `Bun.serve({ fetch: () => ${page}, port: ${web} });`,
            ].join('\n'),
        });
        await fixture.checkout();
        const mac = fixture.start();
        const { id } = await mac.run('claude-launch:web');
        const running = await mac.untilRun(id, (run) => run.url !== null && run.ports.length === 2);

        expect(running).toMatchObject({
            ports: [api, web].sort((a, b) => a - b),
            url: `http://localhost:${web}`,
        });
    });

    test("gets the person's shell and its workspace, and nothing of Haus Computer's own", async () => {
        const fixture = await workspaceWith({
            'conductor.json': JSON.stringify({ scripts: { run: 'env | sort' } }),
        });
        const { path } = await fixture.checkout();
        const mac = fixture.start();
        process.env.HAUS_COMPUTER_CREDENTIAL = 'secret-credential';
        process.env.GIT_ASKPASS = '/haus/askpass';
        try {
            const { id } = await mac.run('conductor:Run');
            expect(await mac.untilRun(id, (run) => run.state === 'exited')).toMatchObject({
                exitCode: 0,
                portTaken: null,
            });
            const lines = (await mac.output(id)).split('\n');
            const port = (await mac.read()).checkouts[0]?.portBase;
            expect(lines).toContain('PERSON_SETTING=yes');
            expect(lines.filter((line) => /^(?:HAUS|CONDUCTOR|GIT)_|^PORT=/u.test(line))).toEqual([
                `CONDUCTOR_PORT=${port}`,
                `CONDUCTOR_WORKSPACE_PATH=${path}`,
                `HAUS_PORT=${port}`,
                `HAUS_WORKSPACE_PATH=${path}`,
                `PORT=${port}`,
            ]);
        } finally {
            delete process.env.HAUS_COMPUTER_CREDENTIAL;
            delete process.env.GIT_ASKPASS;
        }
    });

    test('that loses its port to another Task names the port and that Task', async () => {
        const pinned = await freePort();
        const fixture = await workspaceWith({
            'conductor.json': JSON.stringify({ scripts: { run: `PORT=${pinned} bun web.ts` } }),
            'web.ts': webServer,
        });
        await fixture.checkout('agt_alpha');
        await fixture.checkout('agt_beta');
        const mac = fixture.start();
        const first = await mac.run('conductor:Run', 'agt_beta');
        await mac.untilRun(first.id, (run) => run.url !== null, 'agt_beta');
        const { id } = await mac.run('conductor:Run');
        const lost = await mac.untilRun(id, (run) => run.state === 'exited');

        expect(lost).toMatchObject({
            exitCode: 1,
            portTaken: { holder: { agentId: 'agt_beta' }, port: pinned },
        });
    });

    test('ends with a restart of Haus Computer, which still lists it', async () => {
        const fixture = await workspaceWith({
            'conductor.json': JSON.stringify({ scripts: { run: 'bun web.ts' } }),
            'web.ts': webServer,
        });
        await fixture.checkout();
        const before = fixture.start();
        const { id } = await before.run('conductor:Run');
        const running = await before.untilRun(id, (run) => run.url !== null);

        const after = fixture.start();
        expect((await after.read()).runs).toMatchObject([
            { commandId: 'conductor:Run', exitCode: null, id, name: 'Run', state: 'exited' },
        ]);
        await expect(fetch(running.url ?? '')).rejects.toThrow();
        expect(await after.output(id)).toBe('Haus Computer restarted, which ended this run.');
    });

    test('keeps its worktree from the sweep until it ends', async () => {
        const fixture = await workspaceWith({
            'conductor.json': JSON.stringify({ scripts: { run: 'bun web.ts' } }),
            'web.ts': webServer,
        });
        const { path } = await fixture.checkout();
        const mac = fixture.start();
        const { id } = await mac.run('conductor:Run');
        const sweep = async () =>
            await pruneIdleAgentWorktrees({
                dataRoot: fixture.dataRoot,
                now: ((await lastUseMs(path)) ?? 0) + agentWorktreeIdleMs + 1000,
                serverId: 'srv_1',
            });

        expect(await sweep()).toEqual([]);
        await mac.answer({ agentId: 'agt_alpha', kind: 'stop', runId: id });
        expect(await sweep()).toEqual([path]);
        expect(existsSync(path)).toBe(false);
    });

    test('ends when its Task is archived, unless a restored session checked out again', async () => {
        const fixture = await workspaceWith({
            'conductor.json': JSON.stringify({ scripts: { run: 'bun web.ts' } }),
            'web.ts': webServer,
        });
        await fixture.checkout('agt_alpha', 3);
        const mac = fixture.start();
        const { id } = await mac.run('conductor:Run');
        await mac.workspaces.stopAgent('agt_alpha', 2);
        const spared = await mac.untilRun(id, (run) => run.url !== null);
        const heard = () => mac.announced.splice(0);
        heard();
        mac.workspaces.announceLive();
        expect(heard()).toEqual(['agt_alpha']);
        await mac.workspaces.stopAgent('agt_alpha', 3);
        heard();
        mac.workspaces.announceLive();

        expect(heard()).toEqual([]);
        expect(spared.state).toBe('running');
        expect((await mac.read()).runs).toMatchObject([{ id, state: 'exited' }]);
    });
});

describe('a workspace request', () => {
    test('never leaves the worktrees of its Agent', async () => {
        const fixture = await workspaceWith({});
        await fixture.checkout();
        const mac = fixture.start();

        for (const agentId of ['../agt_alpha', '..', 'agt_alpha/acme', '']) {
            expect(
                await mac.answer({ agentId, app: 'finder', kind: 'open', repository: 'acme/app' })
            ).toEqual({ error: `"${agentId}" cannot name a worktree folder.`, kind: 'failed' });
        }
        for (const repository of ['../..', '../app', 'acme/..', 'acme/app/..']) {
            expect(
                await mac.answer({ agentId: 'agt_alpha', kind: 'files', query: '', repository })
            ).toEqual({
                error: `"${repository}" cannot name a repository folder.`,
                kind: 'failed',
            });
        }
        expect(
            await mac.answer({
                agentId: 'agt_beta',
                kind: 'files',
                query: '',
                repository: 'acme/app',
            })
        ).toEqual({
            error: 'This Task has no worktree of acme/app on this Mac.',
            kind: 'failed',
        });
    });

    test("cannot reach another Agent's run", async () => {
        const fixture = await workspaceWith({
            'conductor.json': JSON.stringify({ scripts: { run: 'echo private' } }),
        });
        await fixture.checkout();
        const mac = fixture.start();
        const { id } = await mac.run('conductor:Run');

        expect(await mac.answer({ agentId: 'agt_beta', kind: 'output', runId: id })).toEqual({
            error: 'That run is no longer listed on this Mac.',
            kind: 'failed',
        });
    });
});

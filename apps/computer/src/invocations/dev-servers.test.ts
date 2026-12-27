import { afterEach, beforeEach, expect, test } from 'bun:test';
import { existsSync } from 'node:fs';
import { mkdir, mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { DevServer } from '@haus/api';
import { isAlive } from '../processes.fixture.ts';
import { handlerInput } from './handler-host.test-support.ts';
import { createInvocationHandler } from './handler.ts';
import type { InvocationHandler } from './operation.ts';

const alpha = 'agt_alphaalphaalpha0';
const beta = 'agt_betabetabetabet0';
const serves = join(import.meta.dir, 'dev-servers.fixture.ts');

let agentsRoot: string;
let frames: { type: string }[];
let handler: InvocationHandler;
let root: string;
let wake = Promise.withResolvers<void>();
const strays: number[] = [];

beforeEach(async () => {
    root = await mkdtemp(join(tmpdir(), 'haus-dev-servers-'));
    agentsRoot = join(root, 'servers', 'srv_1', 'agents');
    await mkdir(agentsRoot, { recursive: true });
    frames = [];
    handler = await createInvocationHandler({
        ...handlerInput(agentsRoot, []),
        lookEveryMs: 100,
        send: (frame) => {
            frames.push(frame);
            wake.resolve();
            wake = Promise.withResolvers<void>();
            return true;
        },
    });
});

afterEach(async () => {
    await Promise.all([handler.fence(alpha), handler.fence(beta)]);
    for (const pid of strays.splice(0).filter(isAlive)) {
        process.kill(pid, 'SIGKILL');
    }
    await rm(root, { force: true, recursive: true });
});

test('each Task lists the pages its own commands serve, and nobody else’s', async () => {
    const outsider = Bun.spawn(['bun', serves, 'page', join(root, 'outsider')], {
        env: { PATH: process.env.PATH },
    });
    strays.push(outsider.pid);
    await run(alpha, `bun ${serves} page one`);
    await run(beta, `bun ${serves} page two & bun ${serves} json three`);
    const [one, two] = [await servedBy(alpha, 'one'), await servedBy(beta, 'two')];
    await Promise.all([servedBy(beta, 'three'), written(join(root, 'outsider'))]);

    expect(await listed((servers) => servers.length === 2)).toEqual([
        { agentId: alpha, port: one.port },
        { agentId: beta, port: two.port },
    ]);
});

test('a server that dropped its tag counts for the Task whose program started it', async () => {
    await run(alpha, `bun ${serves} detached untagged page one`, { background: false });
    const { pid, port } = await servedBy(alpha, 'one');
    strays.push(pid);

    expect(await listed((servers) => servers.length === 1)).toEqual([{ agentId: alpha, port }]);
});

test('a server that outlives the command that started it is still listed and can be stopped', async () => {
    await run(alpha, `bun ${serves} detached page one`, { background: false });
    const { pid, port } = await servedBy(alpha, 'one');
    strays.push(pid);
    await listed((servers) => servers.length === 1);

    expect(await stop({ agentId: alpha, port })).toEqual({ kind: 'stopped' });
    expect(isAlive(pid)).toBe(false);
    expect(reports().at(-1)).toEqual([]);
});

test('Stop ends the whole command, and the Agent is not told its process ended', async () => {
    await run(alpha, `bun ${serves} page one & bun ${serves} json two & wait`);
    const [page, json] = [await servedBy(alpha, 'one'), await servedBy(alpha, 'two')];
    await listed((servers) => servers.length === 1);

    expect(await stop({ agentId: alpha, port: page.port })).toEqual({ kind: 'stopped' });
    expect([page.pid, json.pid].map(isAlive)).toEqual([false, false]);
    expect(frames.filter(({ type }) => type === 'process-exit')).toEqual([]);
});

test('Stop never ends a server another Task or a person started', async () => {
    const outsider = Bun.spawn(['bun', serves, 'page', join(root, 'outsider')], {
        env: { PATH: process.env.PATH },
    });
    strays.push(outsider.pid);
    await run(beta, `bun ${serves} page two`);
    const theirs = await servedBy(beta, 'two');
    const mine = JSON.parse(await written(join(root, 'outsider'))) as { port: number };

    await stop({ agentId: alpha, port: theirs.port });
    await stop({ agentId: alpha, port: mine.port });
    expect([theirs.pid, outsider.pid].map(isAlive)).toEqual([true, true]);
});

test('an archived Task keeps no server, not even one that left its command', async () => {
    await run(alpha, `bun ${serves} detached page one`, { background: false });
    const { pid } = await servedBy(alpha, 'one');
    strays.push(pid);
    handler.receive({ agentId: alpha, generation: 2, type: 'task-archive' });
    await handler.settled();

    expect(isAlive(pid)).toBe(false);
});

test('a reconnect sends the list again, so a Server that restarted has it', async () => {
    await run(alpha, `bun ${serves} page one`);
    const servers = await listed((found) => found.length === 1);
    frames.length = 0;
    await handler.connected();

    expect(reports()[0]).toEqual(servers);
});

async function run(agentId: string, command: string, options = { background: true }) {
    const invocationId = `inv_${crypto.randomUUID()}`;
    handler.receive({
        agentId,
        invocationId,
        notAfter: '2999-01-01T00:00:00.000Z',
        operation: { command, kind: 'bash', ...(options.background ? { background: true } : {}) },
        runId: 'run_1',
        sessionGeneration: 1,
        startRepo: null,
        timeoutMs: 30_000,
        type: 'invoke',
    });
    await handler.settled();
}

async function servedBy(agentId: string, name: string) {
    const text = await written(join(agentsRoot, agentId, 'workspace', name));
    return JSON.parse(text) as { pid: number; port: number };
}

async function written(path: string) {
    while (!existsSync(path)) {
        await Bun.sleep(20);
    }
    return await readFile(path, 'utf8');
}

function reports() {
    return frames.flatMap((frame) =>
        'servers' in frame ? [frame.servers as readonly DevServer[]] : []
    );
}

async function listed(reached: (servers: readonly DevServer[]) => boolean) {
    for (;;) {
        const next = wake.promise;
        const servers = reports().at(-1);
        if (servers && reached(servers)) {
            return servers;
        }
        await next;
    }
}

async function stop(operation: DevServer) {
    handler.receive({ operation, requestId: 'req_1', type: 'dev-server-stop' });
    await handler.settled();
    const result = frames.filter(({ type }) => type === 'dev-server-stop-result').at(-1);
    return result && 'answer' in result ? result.answer : null;
}

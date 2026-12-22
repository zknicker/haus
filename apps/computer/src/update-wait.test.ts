import { afterEach, beforeEach, expect, test } from 'bun:test';
import { generateKeyPairSync } from 'node:crypto';
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { createRunRecords } from './task-workspace/run-records.ts';
import type { ComputerUpdateProgress } from './update-contract.ts';
import { serveArtifact, signedRelease } from './update-release.fixture.ts';
import { runSignedUpdate } from './update.ts';

const serverId = 'srv_updatewait000000';
const hostPath = join(import.meta.dir, 'invocations', 'handler-host.test-support.ts');
const tarball = Buffer.from('verified computer tarball');

let dataRoot: string;
let peer: Awaited<ReturnType<typeof serveArtifact>>;
let daemon: Awaited<ReturnType<typeof startDaemon>>;

beforeEach(async () => {
    dataRoot = await mkdtemp(join(tmpdir(), 'haus-update-wait-'));
    peer = await serveArtifact(tarball);
    daemon = await startDaemon();
});

afterEach(async () => {
    daemon.kill();
    await daemon.exited;
    peer.stop(true);
    await rm(dataRoot, { force: true, recursive: true });
});

test('an update waits for a background process, then for a running command, before it installs', async () => {
    const processGate = makeFifo('process-gate');
    const commandGate = makeFifo('command-gate');
    daemon.send(bash('inv-process', `read line < ${processGate}`, { background: true }));
    await daemon.result('inv-process');
    daemon.send(bash('inv-command', `read line < ${commandGate}; printf done`));
    await daemon.started('inv-command');

    const update = startUpdate();
    await update.reported('waiting-for-agents', 1);
    await update.reported('waiting-for-agents', 1);
    expect(update.installed()).toBe(false);
    await writeFile(processGate, 'go\n');

    await update.reported('installing', 1);
    expect(update.installed()).toBe(false);
    await writeFile(commandGate, 'go\n');

    expect(await update.outcome).toEqual({ status: 'updated', version: '1.1.0' });
    expect(update.installed()).toBe(true);
    expect(await daemon.result('inv-command')).toMatchObject({ outcome: 'completed' });
});

test('a background process that never ends holds the update only to the limit', async () => {
    const gate = makeFifo('gate');
    daemon.send(bash('inv-server', `read line < ${gate}`, { background: true }));
    await daemon.result('inv-server');

    const update = startUpdate(0);

    expect(await update.outcome).toEqual({ status: 'updated', version: '1.1.0' });
    expect(update.counts('waiting-for-agents')).toEqual([1]);
    await writeFile(gate, 'go\n');
});

test('an update waits for a workspace command running in a Task', async () => {
    const run = createRunRecords(join(dataRoot, 'servers', serverId)).open({
        agentId: 'agt_1',
        commandId: 'dev',
        id: 'wrun_dev',
        kind: 'run',
        name: 'Dev server',
        repository: 'zknicker/haus',
        startedAt: new Date().toISOString(),
    });
    await run.save([]);

    const update = startUpdate();
    await update.reported('waiting-for-agents', 1);
    expect(update.installed()).toBe(false);
    await run.close();

    expect(await update.outcome).toEqual({ status: 'updated', version: '1.1.0' });
});

test('work a dead daemon left unfinished does not hold the update', async () => {
    const started = makeFifo('started');
    const gate = makeFifo('gate');
    daemon.send(bash('inv-lost', `echo started > ${started}; read line < ${gate}`));
    expect(await readFile(started, 'utf8')).toBe('started\n');
    daemon.kill();
    await daemon.exited;

    const update = startUpdate();

    expect(await update.outcome).toEqual({ status: 'updated', version: '1.1.0' });
    expect(update.counts('installing').every((count) => count === 0)).toBe(true);
    await writeFile(gate, 'go\n');
});

function startUpdate(liveWorkWaitMs?: number) {
    const keys = generateKeyPairSync('ed25519');
    const seen: ComputerUpdateProgress[] = [];
    const waiters: { count: number; phase: string; resolve(): void }[] = [];
    let isInstalled = false;
    const outcome = runSignedUpdate({
        currentVersion: '1.0.0',
        dataRoot,
        install: async (path) => {
            expect(await readFile(path)).toEqual(tarball);
            isInstalled = true;
        },
        ...(liveWorkWaitMs === undefined ? {} : { liveWorkWaitMs }),
        onProgress: (update) => {
            seen.push(update);
            for (const waiter of waiters.filter(
                ({ count, phase }) => phase === update.phase && count === update.activeAgentCount
            )) {
                waiters.splice(waiters.indexOf(waiter), 1);
                waiter.resolve();
            }
        },
        publicKey: keys.publicKey.export({ format: 'pem', type: 'spki' }).toString(),
        release: signedRelease(peer.url, tarball, keys.privateKey),
        restart: async () => undefined,
        verifyArtifact: async () => undefined,
    });
    return {
        counts: (phase: ComputerUpdateProgress['phase']) =>
            seen
                .filter((update) => update.phase === phase)
                .map((update) => update.activeAgentCount),
        installed: () => isInstalled,
        outcome,
        reported: (phase: ComputerUpdateProgress['phase'], count: number) =>
            Promise.race([
                new Promise<void>((resolve) => waiters.push({ count, phase, resolve })),
                outcome.then(() => {
                    throw new Error('The update finished while work was live.');
                }),
            ]),
    };
}

async function startDaemon() {
    const serverRoot = join(dataRoot, 'servers', serverId);
    const agentsRoot = join(serverRoot, 'agents');
    await mkdir(agentsRoot, { recursive: true });
    const host = Bun.spawn(['bun', hostPath, agentsRoot, '__attachment-daemon', serverId], {
        stderr: 'inherit',
        stdin: 'pipe',
        stdout: 'pipe',
    });
    await writeFile(
        join(serverRoot, 'attachment-daemon.pid'),
        JSON.stringify({ computerId: 'cmp_1', pid: host.pid })
    );
    const frames: Record<string, unknown>[] = [];
    let next = Promise.withResolvers<void>();
    void (async () => {
        let rest = '';
        for await (const chunk of host.stdout.pipeThrough(new TextDecoderStream())) {
            const lines = (rest + chunk).split('\n');
            rest = lines.pop() ?? '';
            frames.push(...lines.map((line) => JSON.parse(line) as Record<string, unknown>));
            next.resolve();
            next = Promise.withResolvers<void>();
        }
    })();
    const frame = async (type: string, invocationId: string) => {
        for (;;) {
            const found = frames.find(
                (candidate) => candidate.type === type && candidate.invocationId === invocationId
            );
            if (found) {
                return found;
            }
            await next.promise;
        }
    };
    return {
        exited: host.exited,
        kill: () => host.kill('SIGKILL'),
        result: (invocationId: string) => frame('invoke-result', invocationId),
        send: (message: unknown) => host.stdin.write(`${JSON.stringify(message)}\n`),
        started: (invocationId: string) => frame('invoke-started', invocationId),
    };
}

function bash(invocationId: string, command: string, extra: { background?: true } = {}) {
    return {
        agentId: 'agt_updatewait000000',
        invocationId,
        notAfter: '2999-01-01T00:00:00.000Z',
        operation: { ...extra, command, kind: 'bash' },
        runId: 'run-1',
        sessionGeneration: 1,
        timeoutMs: 60_000,
        type: 'invoke',
    };
}

function makeFifo(name: string) {
    const path = join(dataRoot, name);
    expect(Bun.spawnSync(['mkfifo', path]).exitCode).toBe(0);
    return path;
}

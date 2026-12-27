import { afterEach, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fauxAssistantMessage, fauxText } from '@earendil-works/pi-ai/providers/faux';
import { xaiProvider } from '@earendil-works/pi-ai/providers/xai';
import type { AgentStartCommand, RunnerSessionPolicy } from '@haus/api';
import { chatGptConnection } from '../codex/codex-connections.fixture.ts';
import { captainPolicy, codexRig, refusesHistory, says } from '../codex/codex-stand-in.ts';
import { connectedRunner } from '../model-connections/connection-test-host.ts';
import { collect, fauxHarness, launch } from '../pi/pi-faux-run.ts';
import { captainSession, driveRoutes } from '../runner-drive-routes.ts';
import { cleanups, drainCleanups, live, startedRun } from '../runner-test-server.ts';
import { freshSession, readAgentSession, writeAgentSession } from './session-file.ts';

afterEach(drainCleanups);

const modelId = 'gpt-6.2-sol';
const run = { modelConnectionId: 'mc_chatgpt', modelId };
const message = {
    chatId: 'chat_1',
    content: 'Ship it',
    createdAt: '2026-12-05T10:00:00.000Z',
    id: 'msg_1',
    senderHandle: 'ada',
    senderType: 'human',
    sequence: 1,
    target: '#all',
} as const;
const woken: Partial<AgentStartCommand> = {
    drainItemIds: ['msg_1'],
    inbox: [message],
    totalPending: 1,
};

async function runnerDir() {
    const dataDir = await mkdtemp(join(tmpdir(), 'haus-codex-turns-'));
    cleanups.push(() => rm(dataDir, { force: true, recursive: true }));
    return dataDir;
}

async function captainOnPi(dataDir: string) {
    const agentDir = join(dataDir, 'agents', 'agt_1');
    const { run: started } = await startedRun();
    const session = await fauxHarness([fauxAssistantMessage([fauxText('Noted, heron.')])])
        .factory(launch(agentDir, started.tools, 'gpt-faux'))
        .openSession({ resumeFrom: undefined, sessionId: 'agt_1-1' });
    const turn = await session.startTurn({ prompt: 'The word is heron.', signal: live() });
    await collect(turn.events);
    await turn.settle();
    await writeAgentSession(agentDir, {
        ...freshSession({ generation: 1, harness: 'pi-durable', modelId }),
        nativeSessionId: await session.stop(),
    });
    return agentDir;
}

test('a Captain that moves to Codex goes on from its conversation, and a Drive outage never calls its rules gone', async () => {
    const dataDir = await runnerDir();
    const agentDir = await captainOnPi(dataDir);
    const files = new Map([['agents/blippy/AGENTS.md', 'Sign off with a heron.']]);
    const down: (string | null)[] = ['haus/AGENTS.md'];
    const routes = driveRoutes('blippy', files, null, captainSession('blippy', null));
    const byPath = routes['/api/agent/artifacts/by-path'];
    const rig = await codexRig({ answer: () => says('msg_1', 'Done.') });
    const runner = async () => {
        const connected = await connectedRunner(xaiProvider(), {
            codex: rig.harness,
            dataDir,
            usageRoutes: {
                ...routes,
                '/api/agent/artifacts/by-path': (body, url, request) =>
                    down.includes(url.searchParams.get('path')) || !byPath
                        ? new Response(null, { status: 503 })
                        : byPath(body, url, request),
            },
        });
        connected.server.send({
            connections: [chatGptConnection('first')],
            type: 'runner-model-connections',
        });
        return connected;
    };
    const first = await runner();
    first.server.start({ ...run, runId: 'run_1' });
    expect(await first.server.frame('turn')).toMatchObject({ status: 'completed' });
    expect(await readAgentSession(agentDir)).toMatchObject({ harness: 'codex-app-server' });
    await first.close();

    down.push('agents/blippy/AGENTS.md', 'agents/blippy/MEMORY.md');
    const second = await runner();
    second.server.start({ ...run, runId: 'run_2' });
    expect(await second.server.frame('turn')).toMatchObject({ status: 'completed' });

    const [moved, after] = rig.openAi.requests.map(({ input }) => JSON.stringify(input));
    for (const input of [moved, after]) {
        expect(input?.split('The word is heron.')).toHaveLength(2);
        expect(input?.split('Noted, heron.')).toHaveLength(2);
        expect(input).toContain('Sign off with a heron.');
        expect(input).not.toContain('haus-rules ends before this part');
    }
});

test('a Captain on another ChatGPT account fails alone, and that account’s connection stays healthy', async () => {
    let isRefusing = false;
    const rig = await codexRig({
        answer: () => (isRefusing ? refusesHistory() : says('msg_1', 'Done.')),
    });
    const runner = await connectedRunner(xaiProvider(), {
        codex: rig.harness,
        usageRoutes: driveRoutes('blippy', new Map(), null, captainSession('blippy', null)),
    });
    const signIn = async (name: string, accountId: string, credentialVersion: number) => {
        const connection = { ...chatGptConnection(name, accountId), credentialVersion };
        await rig.book.replace([connection]);
        runner.server.send({ connections: [connection], type: 'runner-model-connections' });
    };
    await signIn('first', 'acct_1', 1);
    runner.server.start({ ...run, runId: 'run_1' });
    expect(await runner.server.frame('turn')).toMatchObject({ status: 'completed' });

    isRefusing = true;
    await signIn('second', 'acct_2', 2);
    runner.server.start({ ...run, runId: 'run_2' });
    expect(await runner.server.frame('turn')).toMatchObject({
        failureCode: 'authentication-required',
        failureKind: 'authentication',
        status: 'failed',
    });
    expect(runner.server.received).not.toContainEqual(
        expect.objectContaining({ status: 'failed', type: 'runner-connection-status' })
    );
});

test('stopping a Task while its first turn is still being put together gives its slot back', async () => {
    const policy: RunnerSessionPolicy = {
        ...captainPolicy,
        kind: 'task',
        task: {
            captainHandle: 'piper',
            driveFolders: ['agents/piper/tide'],
            issues: [],
            repo: { name: 'ada/tide', ref: null },
            shortId: 'k3mq7xta',
            startedByPerson: false,
            title: 'Ship it',
        },
    };
    const rig = await codexRig({ answer: () => says('msg_1', 'Done.') });
    const runner = await connectedRunner(xaiProvider(), {
        codex: rig.harness,
        usageRoutes: driveRoutes('blippy', new Map(), null, policy),
    });
    runner.server.send({
        connections: [chatGptConnection('first')],
        type: 'runner-model-connections',
    });
    runner.server.start({ ...run, runId: 'run_1', start: woken });
    const toolCallId = 'task-checkout';
    expect(await runner.server.frame('invocation-request')).toMatchObject({
        operation: { kind: 'repo-checkout', repository: 'ada/tide' },
        toolCallId,
    });
    expect(rig.harness.inUse).toBe(1);
    runner.server.send({ agentId: 'agt_1', runId: 'run_1', type: 'stop' });
    expect(await runner.server.frame('invocation-cancel')).toMatchObject({ toolCallId });
    runner.server.answer({ outcome: 'cancelled', runId: 'run_1', seq: 0, toolCallId });

    expect(await runner.server.frame('turn')).toMatchObject({ status: 'interrupted' });
    expect(rig.harness.inUse).toBe(0);
});

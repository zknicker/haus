import { afterEach, expect, test } from 'bun:test';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fauxAssistantMessage, fauxText } from '@earendil-works/pi-ai/providers/faux';
import { xaiProvider } from '@earendil-works/pi-ai/providers/xai';
import type { AgentStartCommand, RunnerSessionPolicy } from '@haus/api';
import { captainPolicy, chatGptConnection, codexRig, says } from '../codex/codex-stand-in.ts';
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
    let isDown = false;
    const routes = driveRoutes('blippy', files, null, captainSession('blippy', null));
    const byPath = routes['/api/agent/artifacts/by-path'];
    const rig = await codexRig({ answer: () => says('msg_1', 'Done.') });
    const runner = async () => {
        const connected = await connectedRunner(xaiProvider(), {
            codex: rig.harness,
            dataDir,
            usageRoutes: {
                ...routes,
                '/api/agent/artifacts/by-path': (...request) =>
                    isDown || !byPath ? new Response(null, { status: 503 }) : byPath(...request),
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

    isDown = true;
    const second = await runner();
    second.server.start({ ...run, runId: 'run_2' });
    expect(await second.server.frame('turn')).toMatchObject({ status: 'completed' });

    const [moved, after] = rig.openAi.requests.map(({ input }) => JSON.stringify(input));
    for (const input of [moved, after]) {
        expect(input?.split('The word is heron.')).toHaveLength(2);
        expect(input?.split('Noted, heron.')).toHaveLength(2);
        expect(input).toContain('Sign off with a heron.');
        expect(input).not.toContain('<haus-rules-01>haus-rules ends before this part');
    }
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
    const opening = Promise.withResolvers<void>();
    const answer = Promise.withResolvers<void>();
    const rig = await codexRig({ answer: () => says('msg_1', 'Done.') });
    const runner = await connectedRunner(xaiProvider(), {
        codex: rig.harness,
        usageRoutes: {
            ...driveRoutes('blippy', new Map(), null, policy),
            '/api/agent/events/visible': async () => {
                opening.resolve();
                await answer.promise;
                return Response.json({ accepted: [] });
            },
        },
    });
    runner.server.send({
        connections: [chatGptConnection('first')],
        type: 'runner-model-connections',
    });
    runner.server.start({ ...run, runId: 'run_1', start: woken });
    await opening.promise;
    expect(rig.harness.inUse).toBe(1);
    runner.server.send({ agentId: 'agt_1', runId: 'run_1', type: 'stop' });
    answer.resolve();

    expect(await runner.server.frame('turn')).toMatchObject({ status: 'interrupted' });
    expect(rig.harness.inUse).toBe(0);
});

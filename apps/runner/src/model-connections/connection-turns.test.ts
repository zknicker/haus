import { afterEach, describe, expect, test } from 'bun:test';
import { chatGptAuthStandIn } from '../codex/chatgpt-auth-stand-in.ts';
import {
    apiKeyConnection,
    chatGptConnection,
    chatGptCredential,
    chatGptPlan,
    chatGptRun,
} from '../codex/codex-connections.fixture.ts';
import { type Answer, inTurn, says } from '../codex/codex-stand-in.ts';
import { drainCleanups } from '../runner-test-server.ts';
import { connectedRunner } from './connection-test-host.ts';

afterEach(drainCleanups);

const refused = () =>
    Response.json({ error: { message: 'Incorrect API key provided.' } }, { status: 401 });

describe('model connections in turns', () => {
    test('a run without a connection for its model fails as access and never calls a model', async () => {
        const runner = await connectedRunner(() => says('msg_1', 'Hello.'));
        runner.server.send({
            connections: [chatGptConnection('first')],
            type: 'runner-model-connections',
        });

        for (const [runId, start] of [
            ['run_1', { modelId: chatGptRun.modelId }],
            ['run_2', { modelConnectionId: 'mc_chatgpt', modelId: 'gemini-4-neon' }],
            ['run_3', { modelConnectionId: 'mc_chatgpt', modelId: 'grok-4.7' }],
        ] as const) {
            runner.server.start({ ...start, runId });
            expect(await runner.server.frame('turn')).toMatchObject({
                failureCode: 'authentication-required',
                failureKind: 'authentication',
                outputProduced: false,
                runId,
                status: 'failed',
            });
        }

        expect(runner.openAi.requests).toEqual([]);
        expect(runner.unread('runner-connection-status')).toEqual([]);
    });

    test('a turn on an API key connection sends that key and reports the connection ready', async () => {
        const runner = await connectedRunner(() => says('msg_1', 'Hello.'));
        runner.server.send({
            connections: [apiKeyConnection('sk-connection-key')],
            type: 'runner-model-connections',
        });

        runner.server.start(chatGptRun);

        expect(await runner.server.frame('runner-connection-status')).toEqual({
            connectionId: 'mc_chatgpt',
            status: 'ready',
            type: 'runner-connection-status',
        });
        expect(await runner.server.frame('turn')).toMatchObject({ status: 'completed' });
        expect(runner.openAi.requests.map(({ authorization }) => authorization)).toEqual([
            'Bearer sk-connection-key',
        ]);
    });

    test('status goes up once per change: failed on a refusal, silent on a repeat, ready on recovery', async () => {
        const provider: { answer: Answer } = { answer: refused };
        const runner = await connectedRunner((request) => provider.answer(request));
        runner.server.send({
            connections: [apiKeyConnection('sk-connection-key')],
            type: 'runner-model-connections',
        });

        runner.server.start({ ...chatGptRun, runId: 'run_1' });
        expect(await runner.server.frame('runner-connection-status')).toEqual({
            connectionId: 'mc_chatgpt',
            detail: expect.stringContaining('Incorrect API key provided.'),
            status: 'failed',
            type: 'runner-connection-status',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            failureCode: 'authentication-required',
            runId: 'run_1',
        });

        runner.server.start({ ...chatGptRun, runId: 'run_2' });
        expect(await runner.server.frame('turn')).toMatchObject({
            failureCode: 'authentication-required',
            runId: 'run_2',
        });
        expect(runner.unread('runner-connection-status')).toEqual([]);

        provider.answer = () => says('msg_1', 'Back.');
        runner.server.start({ ...chatGptRun, runId: 'run_3' });
        expect(await runner.server.frame('runner-connection-status')).toEqual({
            connectionId: 'mc_chatgpt',
            status: 'ready',
            type: 'runner-connection-status',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            runId: 'run_3',
            status: 'completed',
        });
    });

    test('a turn the provider refuses reads the plan capacity right away', async () => {
        const auth = chatGptAuthStandIn({
            token: () => Response.json({ error: 'invalid_grant' }, { status: 400 }),
        });
        const runner = await connectedRunner(refused, {
            authUrl: auth.url,
            usageRoutes: {
                '/backend-api/wham/usage': () =>
                    Response.json({
                        rate_limit: {
                            primary_window: { limit_window_seconds: 18_000, used_percent: 100 },
                        },
                    }),
            },
        });
        runner.server.send({
            connections: [chatGptConnection('first')],
            type: 'runner-model-connections',
        });

        runner.server.start(chatGptRun);

        expect(await runner.server.frame('runner-connection-status')).toMatchObject({
            connectionId: 'mc_chatgpt',
            status: 'failed',
        });
        expect(await runner.server.frame('runner-connection-capacity')).toEqual({
            connectionId: 'mc_chatgpt',
            credentialVersion: 1,
            readAt: expect.any(String),
            type: 'runner-connection-capacity',
            windows: [{ id: 'current-session', label: '5-hour', resetsAt: null, usedPercent: 100 }],
        });
    });

    test('a refresh the provider refuses fails the turn as access, marks the connection failed, and shows no token', async () => {
        const auth = chatGptAuthStandIn({
            token: ({ refresh_token: refresh }) =>
                Response.json(
                    { error: 'invalid_grant', error_description: `No such token ${refresh}` },
                    { status: 400 }
                ),
        });
        const runner = await connectedRunner(inTurn(), { authUrl: auth.url });
        runner.server.send({
            connections: [chatGptPlan(chatGptCredential('first', 0))],
            type: 'runner-model-connections',
        });

        runner.server.start(chatGptRun);

        const status = await runner.server.frame('runner-connection-status');
        expect(status).toEqual({
            connectionId: 'mc_chatgpt',
            detail: 'OAuth refresh failed for openai-codex: OpenAI Codex token refresh failed (400): invalid_grant',
            status: 'failed',
            type: 'runner-connection-status',
        });
        const turn = await runner.server.frame('turn');
        expect(turn).toMatchObject({
            failureCode: 'authentication-required',
            failureKind: 'authentication',
            status: 'failed',
        });
        expect(JSON.stringify([status, turn])).not.toContain('refresh-first');
        expect(auth.sent('token')).toHaveLength(1);
        expect(runner.openAi.requests).toEqual([]);
        expect(runner.unread('runner-connection-credential')).toEqual([]);
    });
});

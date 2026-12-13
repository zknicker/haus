import { afterEach, describe, expect, test } from 'bun:test';
import type { OAuthAuth } from '@earendil-works/pi-ai';
import { xaiProvider } from '@earendil-works/pi-ai/providers/xai';
import { fauxProviderAs } from '../pi/pi-faux-run.ts';
import { drainCleanups } from '../runner-test-server.ts';
import { connectedRunner } from './connection-test-host.ts';
import { answered, chatgptPlan, farFuture, refused, xaiKey } from './connection-turns.fixture.ts';

afterEach(drainCleanups);

describe('model connections in turns', () => {
    test('a run without a connection for its model fails as access and never calls a model', async () => {
        const faux = fauxProviderAs('xai', xaiProvider().auth, ['grok-faux']);
        const runner = await connectedRunner(faux.provider);
        runner.server.send({
            connections: [chatgptPlan('access-1', 'refresh-1', farFuture)],
            type: 'runner-model-connections',
        });

        runner.server.start({ modelId: 'grok-faux', runId: 'run_1' });
        expect(await runner.server.frame('turn')).toMatchObject({
            failureCode: 'authentication-required',
            failureKind: 'authentication',
            outputProduced: false,
            runId: 'run_1',
            status: 'failed',
        });
        runner.server.start({
            modelConnectionId: 'mc_chatgpt',
            modelId: 'grok-faux',
            runId: 'run_2',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            failureCode: 'authentication-required',
            runId: 'run_2',
            status: 'failed',
        });

        expect(faux.core.state.callCount).toBe(0);
        expect(runner.unread('runner-connection-status')).toEqual([]);
    });

    test('a Pi turn on an API key connection sends that key and reports the connection ready', async () => {
        const seen: (string | undefined)[] = [];
        const faux = fauxProviderAs('xai', xaiProvider().auth, ['grok-faux']);
        faux.core.setResponses([answered(seen, 'Hello.')]);
        const runner = await connectedRunner(faux.provider);
        runner.server.send({ connections: [xaiKey], type: 'runner-model-connections' });

        runner.server.start({ modelConnectionId: 'mc_xai', modelId: 'grok-faux' });

        expect(await runner.server.frame('runner-connection-status')).toEqual({
            connectionId: 'mc_xai',
            status: 'ready',
            type: 'runner-connection-status',
        });
        expect(await runner.server.frame('turn')).toMatchObject({ status: 'completed' });
        expect(seen).toEqual(['xai-connection-key']);
    });

    test('status goes up once per change: failed on a refusal, silent on a repeat, ready on recovery', async () => {
        const seen: (string | undefined)[] = [];
        const faux = fauxProviderAs('xai', xaiProvider().auth, ['grok-faux']);
        faux.core.setResponses([
            refused('401 Unauthorized: invalid api key'),
            refused('401 Unauthorized: invalid api key'),
            answered(seen, 'Back.'),
        ]);
        const runner = await connectedRunner(faux.provider);
        runner.server.send({ connections: [xaiKey], type: 'runner-model-connections' });

        runner.server.start({ modelConnectionId: 'mc_xai', modelId: 'grok-faux', runId: 'run_1' });
        expect(await runner.server.frame('runner-connection-status')).toEqual({
            connectionId: 'mc_xai',
            detail: '401 Unauthorized: invalid api key',
            status: 'failed',
            type: 'runner-connection-status',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            failureCode: 'authentication-required',
            runId: 'run_1',
        });

        runner.server.start({ modelConnectionId: 'mc_xai', modelId: 'grok-faux', runId: 'run_2' });
        expect(await runner.server.frame('turn')).toMatchObject({
            failureCode: 'authentication-required',
            runId: 'run_2',
        });
        expect(runner.unread('runner-connection-status')).toEqual([]);

        runner.server.start({ modelConnectionId: 'mc_xai', modelId: 'grok-faux', runId: 'run_3' });
        expect(await runner.server.frame('runner-connection-status')).toEqual({
            connectionId: 'mc_xai',
            status: 'ready',
            type: 'runner-connection-status',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            runId: 'run_3',
            status: 'completed',
        });
        expect(seen).toEqual(['xai-connection-key']);
    });

    test('a turn the provider refuses reads the plan capacity right away', async () => {
        const oauth: OAuthAuth = {
            login: () => Promise.reject(new Error('Sign-in is not part of this test.')),
            name: 'ChatGPT plan',
            refresh: () => Promise.reject(new Error('Refresh is not part of this test.')),
            toAuth: (credential) => Promise.resolve({ apiKey: credential.access }),
        };
        const faux = fauxProviderAs('openai-codex', { oauth }, ['gpt-faux']);
        faux.core.setResponses([refused('401 Unauthorized: token revoked')]);
        const runner = await connectedRunner(faux.provider, {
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
            connections: [chatgptPlan('access-1', 'refresh-1', farFuture)],
            type: 'runner-model-connections',
        });

        runner.server.start({ modelConnectionId: 'mc_chatgpt', modelId: 'gpt-faux' });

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

    test('a refresh the provider refuses fails the turn as access and marks the connection failed', async () => {
        const oauth: OAuthAuth = {
            login: () => Promise.reject(new Error('Sign-in is not part of this test.')),
            name: 'ChatGPT plan',
            refresh: () => Promise.reject(new Error('invalid_grant')),
            toAuth: (credential) => Promise.resolve({ apiKey: credential.access }),
        };
        const faux = fauxProviderAs('openai-codex', { oauth }, ['gpt-faux']);
        const runner = await connectedRunner(faux.provider);
        runner.server.send({
            connections: [chatgptPlan('access-1', 'refresh-1', 0)],
            type: 'runner-model-connections',
        });

        runner.server.start({ modelConnectionId: 'mc_chatgpt', modelId: 'gpt-faux' });

        expect(await runner.server.frame('runner-connection-status')).toEqual({
            connectionId: 'mc_chatgpt',
            detail: 'OAuth refresh failed for openai-codex: invalid_grant',
            status: 'failed',
            type: 'runner-connection-status',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            failureCode: 'authentication-required',
        });
        expect(faux.core.state.callCount).toBe(0);
        expect(runner.unread('runner-connection-credential')).toEqual([]);
    });
});

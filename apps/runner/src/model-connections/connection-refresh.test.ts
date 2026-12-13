import { afterEach, describe, expect, test } from 'bun:test';
import type { OAuthAuth } from '@earendil-works/pi-ai';
import { fauxProviderAs } from '../pi/pi-faux-run.ts';
import { drainCleanups } from '../runner-test-server.ts';
import { connectedRunner } from './connection-test-host.ts';
import { answered, chatgptPlan, farFuture, refused } from './connection-turns.fixture.ts';

afterEach(drainCleanups);

describe('OAuth refresh in turns', () => {
    test('a Pi OAuth refresh goes up from the Server’s version, and a snapshot after the ack wins', async () => {
        const seen: (string | undefined)[] = [];
        const refreshedFrom: string[] = [];
        const oauth: OAuthAuth = {
            login: () => Promise.reject(new Error('Sign-in is not part of this test.')),
            name: 'ChatGPT plan',
            refresh: (credential) => {
                refreshedFrom.push(credential.refresh);
                return Promise.resolve({
                    access: 'access-2',
                    accountId: 'acct_1',
                    expires: farFuture,
                    refresh: 'refresh-2',
                    type: 'oauth',
                });
            },
            toAuth: (credential) => Promise.resolve({ apiKey: credential.access }),
        };
        const faux = fauxProviderAs('openai-codex', { oauth }, ['gpt-faux']);
        faux.core.setResponses([answered(seen, 'First.'), answered(seen, 'Second.')]);
        const runner = await connectedRunner(faux.provider);
        runner.server.send({
            connections: [chatgptPlan('access-1', 'refresh-1', 0)],
            type: 'runner-model-connections',
        });

        runner.server.start({
            modelConnectionId: 'mc_chatgpt',
            modelId: 'gpt-faux',
            runId: 'run_1',
        });
        const rotation = await runner.server.frame('runner-connection-credential');
        expect(rotation).toEqual({
            baseVersion: 1,
            connectionId: 'mc_chatgpt',
            credential: {
                access: 'access-2',
                accountId: 'acct_1',
                expires: farFuture,
                refresh: 'refresh-2',
            },
            previousRefresh: 'refresh-1',
            rotationId: expect.stringMatching(/^[0-9a-f-]{36}$/u),
            type: 'runner-connection-credential',
        });
        expect(await runner.server.frame('turn')).toMatchObject({ runId: 'run_1' });
        expect(runner.book.get('mc_chatgpt')).toEqual(
            chatgptPlan('access-2', 'refresh-2', farFuture)
        );

        runner.server.send({
            connectionId: 'mc_chatgpt',
            credentialVersion: 2,
            result: 'stored',
            rotationId: rotation?.type === 'runner-connection-credential' && rotation.rotationId,
            type: 'runner-connection-credential-ack',
        });
        runner.server.send({
            connections: [chatgptPlan('access-3', 'refresh-3', farFuture, 3)],
            type: 'runner-model-connections',
        });
        runner.server.start({
            modelConnectionId: 'mc_chatgpt',
            modelId: 'gpt-faux',
            runId: 'run_2',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            runId: 'run_2',
            status: 'completed',
        });

        expect(seen).toEqual(['access-2', 'access-3']);
        expect(refreshedFrom).toEqual(['refresh-1']);
    });

    test('a token the provider revokes before it expires is refreshed on the next turn', async () => {
        const seen: (string | undefined)[] = [];
        const refreshedFrom: string[] = [];
        const oauth: OAuthAuth = {
            login: () => Promise.reject(new Error('Sign-in is not part of this test.')),
            name: 'ChatGPT plan',
            refresh: (credential) => {
                refreshedFrom.push(credential.refresh);
                return Promise.resolve({
                    access: 'access-2',
                    accountId: 'acct_1',
                    expires: farFuture,
                    refresh: 'refresh-2',
                    type: 'oauth',
                });
            },
            toAuth: (credential) => Promise.resolve({ apiKey: credential.access }),
        };
        const faux = fauxProviderAs('openai-codex', { oauth }, ['gpt-faux']);
        faux.core.setResponses([
            refused('Your authentication token has expired. Please try refreshing it.'),
            answered(seen, 'Back.'),
        ]);
        const runner = await connectedRunner(faux.provider);
        runner.server.send({
            connections: [chatgptPlan('access-1', 'refresh-1', farFuture)],
            type: 'runner-model-connections',
        });

        runner.server.start({
            modelConnectionId: 'mc_chatgpt',
            modelId: 'gpt-faux',
            runId: 'run_1',
        });
        expect(await runner.server.frame('runner-connection-status')).toMatchObject({
            connectionId: 'mc_chatgpt',
            status: 'failed',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            failureKind: 'authentication',
            runId: 'run_1',
            status: 'failed',
        });
        expect(refreshedFrom).toEqual([]);

        runner.server.start({
            modelConnectionId: 'mc_chatgpt',
            modelId: 'gpt-faux',
            runId: 'run_2',
        });
        expect(await runner.server.frame('runner-connection-credential')).toMatchObject({
            credential: { access: 'access-2', refresh: 'refresh-2' },
            previousRefresh: 'refresh-1',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            runId: 'run_2',
            status: 'completed',
        });
        expect(refreshedFrom).toEqual(['refresh-1']);
        expect(seen).toEqual(['access-2']);
    });
});

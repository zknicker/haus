import { afterEach, describe, expect, test } from 'bun:test';
import { chatGptAuthStandIn, issues } from '../codex/chatgpt-auth-stand-in.ts';
import {
    chatGptConnection,
    chatGptCredential,
    chatGptPlan,
    chatGptRun,
    chatGptToken,
} from '../codex/codex-connections.fixture.ts';
import { inTurn, says } from '../codex/codex-stand-in.ts';
import { drainCleanups } from '../runner-test-server.ts';
import { connectedRunner } from './connection-test-host.ts';

afterEach(drainCleanups);

describe('ChatGPT refresh in turns', () => {
    test('a refresh goes up from the Server’s version, and a snapshot after the ack wins in the next process', async () => {
        const auth = chatGptAuthStandIn({ token: issues('second') });
        const runner = await connectedRunner(() => says('msg_1', 'Done.'), { authUrl: auth.url });
        runner.server.send({
            connections: [chatGptPlan(chatGptCredential('first', 0))],
            type: 'runner-model-connections',
        });

        runner.server.start({ ...chatGptRun, runId: 'run_1' });
        const rotation = await runner.server.frame('runner-connection-credential');
        if (rotation.type !== 'runner-connection-credential') {
            throw new Error(`Expected a rotation, got ${rotation.type}.`);
        }
        expect(rotation).toEqual({
            baseVersion: 1,
            connectionId: 'mc_chatgpt',
            credential: chatGptCredential('second', rotation.credential.expires),
            previousRefresh: 'refresh-first',
            rotationId: expect.stringMatching(/^[0-9a-f-]{36}$/u),
            type: 'runner-connection-credential',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            runId: 'run_1',
            status: 'completed',
        });
        expect(runner.book.get('mc_chatgpt')).toEqual(chatGptPlan(rotation.credential));

        runner.server.send({
            connectionId: 'mc_chatgpt',
            credentialVersion: 2,
            result: 'stored',
            rotationId: rotation.rotationId,
            type: 'runner-connection-credential-ack',
        });
        runner.server.send({
            connections: [chatGptPlan(chatGptCredential('third'), { credentialVersion: 3 })],
            type: 'runner-model-connections',
        });
        await runner.codex.release('agt_1');
        runner.server.start({ ...chatGptRun, runId: 'run_2' });
        expect(await runner.server.frame('turn')).toMatchObject({
            runId: 'run_2',
            status: 'completed',
        });

        expect(runner.openAi.requests.map(({ authorization }) => authorization)).toEqual([
            `Bearer ${chatGptToken('second')}`,
            `Bearer ${chatGptToken('third')}`,
        ]);
        expect(auth.sent('token').map((body) => body.refresh_token)).toEqual(['refresh-first']);
    });

    test('a token the provider revokes before it expires is refreshed within the turn, and the next turn keeps the new one', async () => {
        const auth = chatGptAuthStandIn({ token: issues('second') });
        const runner = await connectedRunner(
            inTurn(
                () =>
                    Response.json(
                        { error: { message: 'Your authentication token has expired.' } },
                        { status: 401 }
                    ),
                () => says('msg_1', 'Done.'),
                () => says('msg_2', 'Again.')
            ),
            { authUrl: auth.url }
        );
        runner.server.send({
            connections: [chatGptConnection('first')],
            type: 'runner-model-connections',
        });

        runner.server.start({ ...chatGptRun, runId: 'run_1' });
        expect(await runner.server.frame('runner-connection-credential')).toMatchObject({
            credential: { access: chatGptToken('second'), refresh: 'refresh-second' },
            previousRefresh: 'refresh-first',
        });
        expect(await runner.server.frame('turn')).toMatchObject({
            runId: 'run_1',
            status: 'completed',
        });
        runner.server.start({ ...chatGptRun, runId: 'run_2' });
        expect(await runner.server.frame('turn')).toMatchObject({
            runId: 'run_2',
            status: 'completed',
        });

        expect(auth.sent('token').map((body) => body.refresh_token)).toEqual(['refresh-first']);
        expect(runner.openAi.requests.map(({ authorization }) => authorization)).toEqual([
            `Bearer ${chatGptToken('first')}`,
            `Bearer ${chatGptToken('second')}`,
            `Bearer ${chatGptToken('second')}`,
        ]);
    });
});

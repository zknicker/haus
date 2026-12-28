import { afterEach, describe, expect, test } from 'bun:test';
import type { RunnerModelConnection, RunnerUpFrame } from '@haus/api';
import { type AuthAnswer, chatGptAuthStandIn, issues } from '../codex/chatgpt-auth-stand-in.ts';
import { chatGptTokens } from '../codex/chatgpt-tokens.ts';
import { chatGptCredential, chatGptPlan } from '../codex/codex-connections.fixture.ts';
import {
    attachRunner,
    drainCleanups,
    type ServerStandIn,
    serverStandIn,
} from '../runner-test-server.ts';

afterEach(drainCleanups);

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/u;
const stale = chatGptCredential('1', 0);
let barriers = 0;

function later(n: number, credentialVersion: number) {
    return chatGptPlan(chatGptCredential(`${n}`), { credentialVersion });
}

async function rotatingRunner(...token: readonly AuthAnswer[]) {
    const auth = chatGptAuthStandIn({ token });
    const server = serverStandIn();
    const runner = await attachRunner(server);
    await server.frame('runner-inventory');
    const tokens = chatGptTokens({
        authUrl: auth.url,
        book: runner.book,
        connectionId: 'mc_chatgpt',
        link: runner.link,
    });
    return { auth, runner, server, tokens };
}

async function handled(server: ServerStandIn) {
    barriers += 1;
    const runId = `run_barrier_${barriers}`;
    server.start({ runId });
    server.start({ runId });
    await server.frame('ack');
}

function snapshot(server: ServerStandIn, connections: RunnerModelConnection[]) {
    server.send({ connections, type: 'runner-model-connections' });
}

function ack(
    server: ServerStandIn,
    rotation: RunnerUpFrame | undefined,
    result: 'failed' | 'stored' | 'superseded',
    credentialVersion: number
) {
    server.send({
        connectionId: 'mc_chatgpt',
        credentialVersion,
        result,
        rotationId: rotation?.type === 'runner-connection-credential' && rotation.rotationId,
        type: 'runner-connection-credential-ack',
    });
}

describe('model connection rotations', () => {
    test('a rotation the Server failed to store stays in use over an older snapshot and is resent after a reconnect', async () => {
        const { runner, server, tokens } = await rotatingRunner(issues('2'));
        snapshot(server, [chatGptPlan(stale)]);
        await handled(server);

        const second = await tokens.fresh();
        const rotation = await server.frame('runner-connection-credential');
        ack(server, rotation, 'failed', 1);
        snapshot(server, [chatGptPlan(stale, { label: 'Plus renamed' })]);
        await handled(server);

        expect(await tokens.fresh()).toEqual(second);
        expect(runner.book.get('mc_chatgpt')).toEqual(
            chatGptPlan(second, { label: 'Plus renamed' })
        );
        expect(second).toEqual(chatGptCredential('2', second.expires));
        expect(rotation).toEqual({
            baseVersion: 1,
            connectionId: 'mc_chatgpt',
            credential: second,
            previousRefresh: 'refresh-1',
            rotationId: expect.stringMatching(uuid),
            type: 'runner-connection-credential',
        });

        server.disconnect();
        expect(await server.frame('runner-connection-credential')).toEqual(rotation);
        ack(server, rotation, 'stored', 2);
        snapshot(server, [chatGptPlan(second, { credentialVersion: 2 })]);
        snapshot(server, [later(9, 3)]);
        await handled(server);

        expect(await tokens.fresh()).toEqual(chatGptCredential('9'));
        expect(runner.book.get('mc_chatgpt')).toEqual(later(9, 3));
    });

    test('two refreshes and a snapshot mid-refresh lose no rotation, and the second waits for the first ack', async () => {
        const asked = Promise.withResolvers<void>();
        const release = Promise.withResolvers<void>();
        const { auth, runner, server, tokens } = await rotatingRunner(async () => {
            asked.resolve();
            await release.promise;
            return issues('2', 0)();
        }, issues('3'));
        snapshot(server, [chatGptPlan(stale)]);
        await handled(server);

        const first = tokens.fresh();
        await asked.promise;
        snapshot(server, [chatGptPlan(stale, { label: 'Plus renamed' })]);
        await handled(server);
        const second = tokens.fresh();
        release.resolve();
        await first;
        const third = await second;
        const firstRotation = await server.frame('runner-connection-credential');
        snapshot(server, [chatGptPlan(stale, { label: 'Plus renamed' })]);
        await handled(server);

        expect(auth.sent('token').map((body) => body.refresh_token)).toEqual([
            'refresh-1',
            'refresh-2',
        ]);
        expect(runner.book.get('mc_chatgpt')).toEqual(
            chatGptPlan(third, { label: 'Plus renamed' })
        );
        expect(third.refresh).toBe('refresh-3');
        expect(firstRotation).toMatchObject({
            baseVersion: 1,
            credential: { refresh: 'refresh-2' },
            previousRefresh: 'refresh-1',
        });
        expect(
            server.received.filter((frame) => frame.type === 'runner-connection-credential')
        ).toEqual([]);

        ack(server, firstRotation, 'stored', 2);
        const secondRotation = await server.frame('runner-connection-credential');
        expect(secondRotation).toEqual({
            baseVersion: 2,
            connectionId: 'mc_chatgpt',
            credential: third,
            previousRefresh: 'refresh-2',
            rotationId: expect.stringMatching(uuid),
            type: 'runner-connection-credential',
        });
        expect(secondRotation).not.toMatchObject({
            rotationId:
                firstRotation.type === 'runner-connection-credential' && firstRotation.rotationId,
        });

        ack(server, secondRotation, 'stored', 3);
        snapshot(server, [chatGptPlan(third, { credentialVersion: 3 })]);
        snapshot(server, [later(4, 4)]);
        await handled(server);
        expect(runner.book.get('mc_chatgpt')).toEqual(later(4, 4));
    });

    test('a superseded rotation gives way to the Server’s credential once its snapshot lands', async () => {
        const { runner, server, tokens } = await rotatingRunner(issues('2'));
        snapshot(server, [chatGptPlan(stale)]);
        await handled(server);

        const second = await tokens.fresh();
        const rotation = await server.frame('runner-connection-credential');
        ack(server, rotation, 'superseded', 2);
        snapshot(server, [chatGptPlan(stale)]);
        await handled(server);
        expect(await tokens.fresh()).toEqual(second);

        snapshot(server, [later(7, 2)]);
        await handled(server);
        expect(runner.book.get('mc_chatgpt')).toEqual(later(7, 2));
        ack(server, rotation, 'failed', 2);
        server.disconnect();
        await server.frame('runner-inventory');
        await handled(server);
        expect(
            server.received.filter((frame) => frame.type === 'runner-connection-credential')
        ).toEqual([]);
    });
});

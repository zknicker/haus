import { afterAll, beforeAll, expect, test } from 'bun:test';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { captureAllTopics, publishedSince } from './realtime-capture.ts';
import { collectStream } from './realtime-stream.ts';
import { createTestServer } from './server.fixture.ts';

let harness: HausServerHarness;
let owner: HausClient;
let peer: HausClient;
let chatId: string;
let peerUserId: string;
let serverId: string;

beforeAll(async () => {
    harness = await startHausServerHarness();
    owner = await signIn('user_composition_owner');
    peer = await signIn('user_composition_peer');
    const server = await createTestServer(owner, {
        displayName: 'Composition Server',
        slug: 'composition-server',
    });
    await peer.trpc.server.create.mutate({
        displayName: 'Composition Peer',
        slug: 'composition-peer',
    });
    const [peerUser] = (await harness.sql`
        select id from users where auth_subject = 'user_composition_peer'
    `) as { id: string }[];

    chatId = server.channels[0].id;
    peerUserId = peerUser.id;
    serverId = server.id;
    await harness.sql`
        insert into server_memberships (id, server_id, user_id, role)
        values ('mem_composition_peer', ${serverId}, ${peerUserId}, 'member')
    `;
    await harness.sql`
        insert into channel_members (server_id, chat_id, user_id)
        values (${serverId}, ${chatId}, ${peerUserId})
    `;
});

afterAll(async () => {
    owner.close();
    peer.close();
    await harness.close();
});

test('composition is best-effort, live-only, and never persisted', async () => {
    const realtime = captureAllTopics();
    await owner.trpc.chat.publishComposition.mutate({
        chatId,
        compositionId: 'composition-before-subscribe',
        serverId,
        text: 'not replayed',
    });

    const stream = collectStream(peer.trpc.chat.onComposition, { chatId, serverId });
    try {
        await stream.started;

        await owner.trpc.chat.publishComposition.mutate({
            chatId,
            compositionId: 'composition-live',
            serverId,
            text: 'live draft',
        });
        await expect(stream.next()).resolves.toMatchObject({
            chatId,
            compositionId: 'composition-live',
            serverId,
            text: 'live draft',
        });
        expect(await publishedSince(realtime, serverId)).toEqual([]);
    } finally {
        stream.stop();
        realtime.stop();
    }
});

test('composition delivery fails once membership is revoked', async () => {
    const stream = collectStream(peer.trpc.chat.onComposition, { chatId, serverId });
    try {
        await stream.started;
        await harness.sql`
            update server_memberships set revoked_at = now()
            where server_id = ${serverId} and user_id = ${peerUserId}
        `;
        await owner.trpc.chat.publishComposition.mutate({
            chatId,
            compositionId: 'composition-revoked',
            serverId,
            text: 'must not arrive',
        });

        await expect(stream.ended()).resolves.toMatchObject({
            data: { code: 'FORBIDDEN', hausRefusal: 'membership_lost' },
        });
        expect(stream.events).toEqual([]);
    } finally {
        stream.stop();
    }
});

async function signIn(subject: string) {
    const token = await harness.humans.mintSessionToken(subject);
    return createHausClient(harness, token);
}

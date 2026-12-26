import { expect, test } from 'bun:test';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentHearingFixture } from './agent-hearing.fixture.ts';

const { agents, channel, fixture, heard, send } = agentHearingFixture();

test('an inline reply reaches the member Captains, mentioned or not', async () => {
    const root = await send(channel('web'), 'Which cache do we keep?');

    expect(await heard(await send(channel('web'), 'The edge one?', root))).toEqual(['ari', 'cyl']);
    expect(await heard(await send(channel('web'), '@ari do you agree?', root))).toEqual([
        'ari',
        'cyl',
    ]);
});

test("after the only follower retired, a person's reply still reaches the hearers", async () => {
    const fen = await fixture.createAgent('Fen', 'fen');
    await fixture.owner.trpc.chat.addChannelMembers.mutate({
        agentIds: [fen],
        chatId: channel('web'),
        serverId: fixture.serverId,
        userIds: [],
    });
    const root = await send(channel('web'), 'Who owns the CDN bill?');
    await send(channel('web'), '@fen can you check?', root);
    await fixture.owner.trpc.agent.delete.mutate({
        agentId: fen,
        confirmation: 'Fen',
        serverId: fixture.serverId,
    });

    expect(await heard(await send(channel('web'), 'Any news on it?', root))).toEqual([
        'ari',
        'cyl',
    ]);
});

test('a member Captain that unfollows a chain keeps its queued replies and keeps hearing it', async () => {
    const root = await send(channel('web'), 'Do we keep the beta banner?');
    await send(channel('web'), '@ari your call.', root);
    const queued = await send(channel('web'), 'No rush on it.', root);
    const ari = await fixture.mintRunner(createOpaqueId('run'), agents.ari, channel('web'));
    const unfollowed = await fixture.post('/api/agent/messages/unfollow', ari, {
        messageId: root,
        target: '#web',
    });

    expect(unfollowed.status).toBe(200);
    expect(await heard(queued)).toEqual(['ari', 'cyl']);
    expect(await heard(await send(channel('web'), 'Keeping it.', root))).toEqual(['ari', 'cyl']);
});

test('a Captain outside the channel cannot follow a chain, and hears none of it', async () => {
    const root = await send(channel('web'), 'Should the API version its errors?');
    const bex = await fixture.mintRunner(createOpaqueId('run'), agents.bex, channel('web'));
    const followed = await fixture.post('/api/agent/messages/follow', bex, {
        messageId: root,
        target: '#web',
    });

    expect(followed.status).toBe(403);
    expect(followed.body).toMatchObject({ code: 'POST_OUTSIDE_CHANNEL' });
    expect(await heard(await send(channel('web'), 'Settling it here.', root))).toEqual([
        'ari',
        'cyl',
    ]);
});

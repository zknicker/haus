import { beforeAll, expect, test } from 'bun:test';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestChannel } from './channel.fixture.ts';
import { whileServerRowIsHeld } from './server-row-lock.ts';
import { seedTaskAgent } from './task-agent.fixture.ts';

const fixture = agentCreationFixture();
let orbit: { runId: string; token: string };
let peer: { runId: string; token: string };

beforeAll(async () => {
    orbit = await fixture.mintRunner('run_claims_orbit', fixture.orbitAgentId);
    peer = await fixture.mintRunner('run_claims_peer', fixture.peerAgentId);
});

test('a claim in a channel cannot go to a Task’s Agent', async () => {
    const chatId = await open('hand-off');
    const task = await seedTaskAgent(fixture.harness, {
        captainId: fixture.orbitAgentId,
        computerId: fixture.computerId,
        projectId: fixture.projectId,
        serverId: fixture.serverId,
    });
    const refused = {
        body: {
            code: 'TASK_CONFLICT',
            message: `@${task.handle} isn't in #hand-off, so a claim here can't go to it. A claim in a channel goes to a Captain who is in it.`,
        },
        status: 409,
    };

    expect(await createClaims('#hand-off', orbit, { assignee: `@${task.handle}` })).toMatchObject(
        refused
    );
    const { claim } = await personClaim(chatId);
    expect(
        await fixture.post('/api/agent/claims/assign', orbit, {
            assignee: `@${task.handle}`,
            number: claim.number,
            target: '#hand-off',
        })
    ).toMatchObject(refused);
    await expect(
        fixture.owner.trpc.claim.assign.mutate({
            assignee: { agentId: task.agentId },
            expectedVersion: claim.version,
            messageId: claim.messageId,
            serverId: fixture.serverId,
        })
    ).rejects.toMatchObject({
        data: { code: 'BAD_REQUEST' },
        message: 'The assigned Captain must be in this channel.',
    });
    expect(await claimsIn(chatId)).toEqual([{ assignee_agent_id: null }]);
});

test('a Captain that leaves while its claim waits its turn does not create it', async () => {
    const chatId = await open('leaving-writer');

    const refused = await whileLeaving(chatId, fixture.orbitAgentId, () =>
        createClaims('#leaving-writer', orbit)
    );

    expect(refused).toMatchObject({ body: { code: 'POST_OUTSIDE_CHANNEL' }, status: 403 });
    expect(await claimsIn(chatId)).toEqual([]);
});

test('a Captain that leaves while a claim for it waits its turn is not handed it', async () => {
    const chatId = await open('leaving-assignee', [fixture.peerAgentId]);

    const refused = await whileLeaving(chatId, fixture.peerAgentId, () =>
        createClaims('#leaving-assignee', orbit, { assignee: '@peer' })
    );

    expect(refused).toMatchObject({
        body: { message: expect.stringContaining("@peer isn't in #leaving-assignee") },
        status: 409,
    });
    expect(await claimsIn(chatId)).toEqual([]);
});

test('a Captain that leaves while it waits neither takes nor hands on a claim', async () => {
    const chatId = await open('leaving-taker', [fixture.peerAgentId]);
    const { claim } = await personClaim(chatId);
    const target = { number: claim.number, target: '#leaving-taker' };

    const taken = await whileLeaving(chatId, fixture.orbitAgentId, () =>
        fixture.post('/api/agent/claims/claim', orbit, {
            numbers: [target.number],
            target: target.target,
        })
    );
    await join(chatId, fixture.orbitAgentId);
    const handed = await whileLeaving(chatId, fixture.orbitAgentId, () =>
        fixture.post('/api/agent/claims/assign', orbit, { ...target, assignee: '@peer' })
    );

    const refused = { body: { code: 'POST_OUTSIDE_CHANNEL' }, status: 403 };
    expect(taken).toMatchObject(refused);
    expect(handed).toMatchObject(refused);
    expect(await claimsIn(chatId)).toEqual([{ assignee_agent_id: null }]);
});

test('a Captain outside an archived channel cannot bring it back with a claim', async () => {
    const chatId = await open('put-away');
    const chat = { chatId, serverId: fixture.serverId };
    await fixture.owner.trpc.chat.archiveChannel.mutate(chat);

    expect(await createClaims('#put-away', peer)).toMatchObject({
        body: { code: 'POST_OUTSIDE_CHANNEL' },
        status: 403,
    });

    expect((await fixture.owner.trpc.chat.get.query(chat)).archivedAt).toBeString();
    expect(await claimsIn(chatId)).toEqual([]);
});

test('a claim that names a person outside the channel is refused, and reaches them once they are in it', async () => {
    const { harness, orbitAgentId, owner, ownerUserId, serverId } = fixture;
    const chatId = await open('claim-names');
    const chat = { chatId, serverId };
    await owner.trpc.chat.removeChannelMember.mutate({ ...chat, userId: ownerUserId });
    const input = {
        content: 'Get the list from @ada',
        nonce: 'claim-names-person',
        target: '#claim-names',
    };

    expect(await fixture.post('/api/agent/claims/create', orbit, input)).toMatchObject({
        body: {
            code: 'MENTION_OUTSIDE_CHANNEL',
            message: '@ada isn’t in #claim-names, so this won’t reach them.',
        },
        status: 403,
    });
    expect(await claimsIn(chatId)).toEqual([]);

    await owner.trpc.chat.addChannelMembers.mutate({ ...chat, userIds: [ownerUserId] });
    const created = await fixture.post('/api/agent/claims/create', orbit, input);
    expect(created.status).toBe(200);
    expect(await fixture.post('/api/agent/claims/create', orbit, input)).toEqual(created);
    expect(
        await harness.sql`
            select author_agent_id, content, mentioned_user_ids
            from chat_messages where chat_id = ${chatId}
        `
    ).toEqual([
        {
            author_agent_id: orbitAgentId,
            content: `Get the list from [@ada](user://${ownerUserId})`,
            mentioned_user_ids: [ownerUserId],
        },
    ]);
});

async function open(name: string, others: string[] = []) {
    const { id } = await createTestChannel(fixture.owner, {
        agentIds: [fixture.orbitAgentId, ...others],
        name,
        serverId: fixture.serverId,
    });
    return id;
}

async function createClaims(
    target: string,
    runner: { token: string },
    extra: { assignee?: string } = {}
) {
    return await fixture.post('/api/agent/claims/create', runner, {
        ...extra,
        content: 'Check the importer',
        nonce: crypto.randomUUID(),
        target,
    });
}

async function personClaim(chatId: string) {
    return await fixture.owner.trpc.claim.create.mutate({
        chatId,
        content: 'Check the exporter',
        nonce: crypto.randomUUID(),
        serverId: fixture.serverId,
    });
}

async function join(chatId: string, agentId: string) {
    await fixture.owner.trpc.chat.addChannelMembers.mutate({
        agentIds: [agentId],
        chatId,
        serverId: fixture.serverId,
    });
}

async function whileLeaving(
    chatId: string,
    agentId: string,
    write: () => ReturnType<typeof createClaims>
) {
    const { harness, serverId } = fixture;
    const started = Promise.withResolvers<Awaited<ReturnType<typeof createClaims>>>();
    await whileServerRowIsHeld(harness.sql, serverId, async (queued) => {
        void write().then(started.resolve, started.reject);
        await queued(1);
        await harness.sql`
            delete from channel_members where chat_id = ${chatId} and agent_id = ${agentId}
        `;
    });
    return await started.promise;
}

async function claimsIn(chatId: string) {
    return await fixture.harness.sql`
        select assignee_agent_id from message_claims where chat_id = ${chatId}
    `;
}

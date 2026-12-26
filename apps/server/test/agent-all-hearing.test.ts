import { afterAll, beforeAll, expect, test } from 'bun:test';
import { readRoutingAgents } from '../src/message-routing/context.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentHearingFixture } from './agent-hearing.fixture.ts';
import { createInlineReplyHelpers } from './haus-inline-replies-helpers.ts';

const hearing = agentHearingFixture();
const { agents, channel, fixture, heard, send } = hearing;
const { sendAgentMessage } = createInlineReplyHelpers(fixture);
const everyone = ['ari', 'bex', 'cove', 'cyl', 'dov', 'gus', 'orbit', 'peer'];
let connection: HausConnection;

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
});

afterAll(async () => {
    await connection?.close();
});

test('an unaddressed message reaches every member Captain, wherever it is homed', async () => {
    expect(await heard(await send(channel('everyone'), 'Team-wide update.'))).toEqual(everyone);
});

test('an Agent posting in a channel is not among its own hearers', async () => {
    const orbit = await fixture.mintRunner(
        createOpaqueId('run'),
        fixture.orbitAgentId,
        channel('everyone')
    );
    const sent = await sendAgentMessage(orbit.token, {
        content: 'Release notes are out.',
        nonce: createOpaqueId('n'),
        target: '#everyone',
    });

    expect(sent.body.state).toBe('sent');
    expect(await heard(sent.body.message?.id ?? '')).toEqual(
        everyone.filter((handle) => handle !== 'orbit')
    );
});

test('routing candidates are every member Captain', async () => {
    const message = await send(channel('everyone'), 'Who can take the release?');
    const routing = await readRoutingAgents(connection.db, fixture.serverId, channel('everyone'));

    expect(routing.map((agent) => agent.handle).toSorted()).toEqual(everyone);
    expect(await routingCandidates(message)).toEqual(everyoneIds());
});

test('a retired Captain leaves the channel and hears nothing more', async () => {
    const rex = await fixture.createAgent('Rex', 'rex');
    expect(await heard(await send(channel('everyone'), 'Rex is not in here yet.'))).toEqual(
        everyone
    );
    await fixture.owner.trpc.chat.addChannelMembers.mutate({
        agentIds: [rex],
        chatId: channel('everyone'),
        serverId: fixture.serverId,
        userIds: [],
    });
    expect(await heard(await send(channel('everyone'), 'Before Rex retires.'))).toEqual(
        [...everyone, 'rex'].toSorted()
    );
    await fixture.owner.trpc.agent.delete.mutate({
        agentId: rex,
        confirmation: 'Rex',
        serverId: fixture.serverId,
    });

    expect(await heard(await send(channel('everyone'), 'After Rex retires.'))).toEqual(everyone);
    expect(
        await fixture.harness.sql`select chat_id from channel_members where agent_id = ${rex}`
    ).toEqual([]);
});

function everyoneIds() {
    return [
        agents.ari,
        agents.bex,
        fixture.coveAgentId,
        agents.cyl,
        agents.dov,
        agents.gus,
        fixture.orbitAgentId,
        fixture.peerAgentId,
    ].toSorted() as string[];
}

async function routingCandidates(messageId: string) {
    const [row] = (await fixture.harness.sql`
        select delivery_routing from chat_messages where id = ${messageId}
    `) as { delivery_routing: { candidateAgentIds: string[] } | null }[];
    return row?.delivery_routing?.candidateAgentIds ?? null;
}

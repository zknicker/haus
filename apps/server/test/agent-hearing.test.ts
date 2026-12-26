import { afterAll, beforeAll, expect, test } from 'bun:test';
import { followAgentTask } from '../src/agent-api/attention.ts';
import { readRoutingAgents } from '../src/message-routing/context.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { agentHearingFixture } from './agent-hearing.fixture.ts';

const hearing = agentHearingFixture();
const { agents, channel, fixture, heard, project, send, startTask, unfollow } = hearing;
let connection: HausConnection;

beforeAll(async () => {
    connection = await connectHausDatabase(fixture.harness.databaseUrl);
});

afterAll(async () => {
    await connection?.close();
});

test('a message in a channel reaches every member Captain', async () => {
    expect(await heard(await send(channel('web'), 'Morning, web.'))).toEqual(['ari', 'cyl']);
});

test("a Project's Captain does not hear an unaddressed message in a Task of its Project", async () => {
    const task = await startTask('web', 'Ship the landing page');

    expect(await heard(await send(task.chatId, 'Progress on the page.'))).toEqual([]);
});

test('a channel reaches no Captain outside it, whatever Project it is homed in', async () => {
    expect(await heard(await send(channel('web'), 'Plain web traffic.'))).toEqual(['ari', 'cyl']);
    expect(await heard(await send(channel('api'), 'Plain API traffic.'))).toEqual(['bex', 'dov']);
});

test('a home Captain hears its own Project Task only while it follows it', async () => {
    const task = await startTask('web', 'Tune the images');

    expect(await heard(await send(task.chatId, '@ari can you take a look?'))).toEqual(['ari']);
    expect(await heard(await send(task.chatId, 'The mention was one message.'))).toEqual([]);
    await follow('ari', task);
    expect(await heard(await send(task.chatId, 'Still yours.'))).toEqual(['ari']);
    expect(await unfollow('ari', task)).toBe(200);
    expect(await heard(await send(task.chatId, 'After the unfollow.'))).toEqual([]);
});

test('a DM reaches its Agent wherever it lives', async () => {
    const sent = await fixture.owner.trpc.chat.send.mutate({
        agentId: agents.bex ?? '',
        content: 'Quick question.',
        nonce: createOpaqueId('n'),
        serverId: fixture.serverId,
        targetKind: 'captain',
    });

    expect(await heard(sent.message.id)).toEqual(['bex']);
});

test("routing judges only among the channel's Captains", async () => {
    const message = await send(channel('web'), 'Who wants this one?');

    expect(await routingHandles('web')).toEqual(['ari', 'cyl']);
    expect(await routingHandles('web', [agents.gus ?? ''])).toEqual(['ari', 'cyl', 'gus']);
    expect(await routingCandidates(message)).toEqual(
        [agents.ari, agents.cyl].toSorted() as string[]
    );
});

test('a channel with no Captain and a Project with no home Captain reach no Agent', async () => {
    const task = await startTask('empty', 'Sort the backlog');

    expect(await heard(await send(channel('empty'), 'Anyone here?'))).toEqual([]);
    expect(await heard(await send(task.chatId, 'Where do we start?'))).toEqual([]);
    expect(await routingHandles('empty')).toEqual([]);
});

test('joining a channel changes delivery from the next message, and moving home does not', async () => {
    const dov = agents.dov ?? '';
    await fixture.owner.trpc.agent.setHome.mutate({
        agentId: dov,
        projectId: project('web'),
        serverId: fixture.serverId,
    });
    const before = await send(channel('web'), 'After the move, before joining.');
    await fixture.owner.trpc.chat.addChannelMembers.mutate({
        agentIds: [dov],
        chatId: channel('web'),
        serverId: fixture.serverId,
        userIds: [],
    });

    expect(await heard(before)).toEqual(['ari', 'cyl']);
    expect(await heard(await send(channel('web'), 'After joining.'))).toEqual([
        'ari',
        'cyl',
        'dov',
    ]);
    expect(await heard(await send(channel('api'), 'Still in here.'))).toEqual(['bex', 'dov']);
});

test("an unfollow withdraws the Task's queued work, even in the agent's own Project", async () => {
    agents.hal = await fixture.createAgent('hal', 'hal');
    await fixture.owner.trpc.agent.setHome.mutate({
        agentId: agents.hal,
        projectId: project('web'),
        serverId: fixture.serverId,
    });
    const task = await startTask('web', 'Audit the fonts');
    await follow('hal', task);
    const queued = await send(task.chatId, 'Two weights are missing.');

    expect(await heard(queued)).toEqual(['hal']);
    expect(await unfollow('hal', task)).toBe(200);
    expect(await heard(queued)).toEqual([]);
});

async function follow(handle: string, task: { chatId: string }) {
    await followAgentTask(connection.db, {
        agentId: agents[handle] ?? '',
        serverId: fixture.serverId,
        taskChatId: task.chatId,
    });
}

async function routingHandles(name: string, mentioned: string[] = []) {
    const routing = await readRoutingAgents(
        connection.db,
        fixture.serverId,
        channel(name),
        mentioned
    );
    return routing.map((agent) => agent.handle).toSorted();
}

async function routingCandidates(messageId: string) {
    const [row] = (await fixture.harness.sql`
        select delivery_routing from chat_messages where id = ${messageId}
    `) as { delivery_routing: { candidateAgentIds: string[] } | null }[];
    return row?.delivery_routing?.candidateAgentIds ?? null;
}

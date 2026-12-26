import { expect, test } from 'bun:test';
import { agentUpdatedTopic, chatLifecycleTopic } from '../src/realtime/topics.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { createTestProject } from './project.fixture.ts';
import { captureTopic, settleRealtime } from './realtime-capture.ts';
import { startTestTask } from './task-place.fixture.ts';

const fixture = agentCreationFixture();

test('creation records the Agent and memberships without messages, Tasks, or inbox work for anyone else', async () => {
    const runner = await fixture.mintRunner('run_create_happy');
    const before = await conversationCounts();
    const lifecycle = captureTopic(chatLifecycleTopic);
    const updates = captureTopic(agentUpdatedTopic);
    const created = await fixture.postCreate(runner, fixture.createBody({ nonce: 'create-happy' }));

    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({
        agent: { displayName: 'Scout', handle: 'scout', retired: false },
        avatar: { status: 'none' },
        computerId: fixture.computerId,
        idempotent: false,
        modelId: 'gpt-5.6-sol',
        reasoningEffort: 'medium',
        runtimeId: 'codex',
    });
    expect(created.body).not.toHaveProperty('messageId');
    expect(created.body).not.toHaveProperty('sequence');
    const agentId = created.body.agent?.agentId ?? '';
    expect(await fixture.readAgentRow(agentId)).toMatchObject({
        created_by_agent_id: fixture.orbitAgentId,
        creation_message_id: null,
        desired_model_id: 'gpt-5.6-sol',
    });
    expect(await conversationCounts()).toEqual(before);
    await settleRealtime();
    expect(lifecycle.events.map((event) => event.action)).toEqual(['created']);
    expect(await updates.next()).toMatchObject({ agentId, serverId: fixture.serverId });
    lifecycle.stop();
    updates.stop();
});

test('the creator introduces the returned handle through ordinary send with a session stamp', async () => {
    const runner = await fixture.mintRunner('run_create_intro');
    const created = await fixture.postCreate(
        runner,
        fixture.createBody({
            displayName: 'Lookout',
            nonce: 'create-intro',
        })
    );
    expect(created.status).toBe(200);
    const handle = created.body.agent?.handle ?? '';
    const added = await fixture.post('/api/agent/channels/add', runner, {
        members: [`@${handle}`],
        target: '#product',
    });
    expect(added.status).toBe(200);
    const sent = await fixture.post('/api/agent/messages/send', runner, {
        content: `Meet @${handle}, our delivery teammate.`,
        nonce: 'ordinary-introduction',
        target: '#product',
    });
    expect(sent.status).toBe(200);
    const [message] = await fixture.harness.sql`
        select content, body_kind, session_generation from chat_messages
        where server_id = ${fixture.serverId} and nonce = 'ordinary-introduction'
    `;
    expect(message).toMatchObject({ body_kind: 'text', session_generation: 1 });
    expect(message.content).toContain(`agent://${created.body.agent?.agentId}`);
});

test('a replayed nonce returns the same Agent and creates nothing new', async () => {
    const runner = await fixture.mintRunner('run_create_replay');
    const body = fixture.createBody({ displayName: 'Echo', nonce: 'create-replay' });

    const first = await fixture.postCreate(runner, body);
    expect(first.status).toBe(200);
    const second = await fixture.postCreate(runner, body);

    expect(second.status).toBe(200);
    expect(second.body).toMatchObject({
        agent: { agentId: first.body.agent?.agentId },
        idempotent: true,
    });
    expect(await countAgentsNamed('Echo')).toBe(1);
});

test('a reused nonce with different values is refused as a conflict', async () => {
    const runner = await fixture.mintRunner('run_create_conflict');
    const first = await fixture.postCreate(
        runner,
        fixture.createBody({ displayName: 'Tally', nonce: 'create-conflict' })
    );
    expect(first.status).toBe(200);

    const conflict = await fixture.postCreate(
        runner,
        fixture.createBody({ displayName: 'Tally Two', nonce: 'create-conflict' })
    );
    expect(conflict.status).toBe(409);
    expect(conflict.body).toMatchObject({ code: 'AGENT_CREATE_IDEMPOTENCY_CONFLICT' });
    expect(await countAgentsNamed('Tally Two')).toBe(0);
});

test('a Task in an archived Project refuses the creation', async () => {
    const { serverId } = fixture;
    const { id: projectId } = await createTestProject(fixture.owner, {
        name: 'retired-lane',
        serverId,
    });
    const task = await startTestTask(fixture.harness, fixture.owner, {
        channelId: fixture.channelId,
        projectId,
        serverId,
        title: 'Left behind',
    });
    await fixture.owner.trpc.project.archive.mutate({ projectId, serverId });
    const runner = await fixture.mintRunner('run_create_archived');

    const refused = await fixture.postCreate(
        runner,
        fixture.createBody({
            displayName: 'Archived',
            nonce: 'create-archived',
            target: `task:${task.shortId}`,
        })
    );

    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ code: 'TARGET_READ_ONLY' });
    expect(await countAgentsNamed('Archived')).toBe(0);
});

test('a Chat that moved since the Agent last read it refuses the creation', async () => {
    const runner = await fixture.mintRunner('run_create_stale');
    await fixture.owner.trpc.chat.send.mutate({
        chatId: fixture.channelId,
        content: 'One more thing before you hire.',
        nonce: 'create-stale-human',
        serverId: fixture.serverId,
    });

    const stale = await fixture.postCreate(
        runner,
        fixture.createBody({ displayName: 'Stale', nonce: 'create-stale' })
    );
    expect(stale.status).toBe(409);
    expect(stale.body).toMatchObject({ code: 'CHAT_VIEW_STALE' });
    expect(await countAgentsNamed('Stale')).toBe(0);
});

async function countAgentsNamed(displayName: string) {
    const [row] = (await fixture.harness.sql`
        select count(*)::int as total from agents
        where server_id = ${fixture.serverId} and display_name = ${displayName}
    `) as { total: number }[];
    return row.total;
}

async function conversationCounts() {
    const [row] = await fixture.harness.sql`
        select
            (select count(*)::int from chat_messages where server_id = ${fixture.serverId}) as messages,
            (select count(*)::int from chats where server_id = ${fixture.serverId} and kind = 'task') as tasks,
            (select count(*)::int from agent_inbox where server_id = ${fixture.serverId} and source <> 'greeting') as inbox
    `;
    return row;
}

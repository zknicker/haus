import { expect, test } from 'bun:test';
import { agentUpdatedTopic, chatLifecycleTopic } from '../src/realtime/topics.ts';
import { agentCreationFixture } from './agent-creation-fixture.ts';
import { createTestProject } from './project.fixture.ts';
import { captureTopic, settleRealtime } from './realtime-capture.ts';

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
    expect(lifecycle.events.map((event) => event.action)).toEqual(['created', 'updated']);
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
    const sent = await fixture.post('/api/agent/messages/send', runner, {
        content: `Meet @${handle}, our delivery teammate.`,
        nonce: 'ordinary-introduction',
        target: '#all',
    });
    expect(sent.status).toBe(200);
    const [message] = await fixture.harness.sql`
        select content, body_kind, session_generation from chat_messages
        where server_id = ${fixture.serverId} and nonce = 'ordinary-introduction'
    `;
    expect(message).toMatchObject({ body_kind: 'text', session_generation: 1 });
    expect(message.content).toContain(`agent://${created.body.agent?.agentId}`);
});

test('a colliding name returns the minted handle without needing announcement text', async () => {
    const runner = await fixture.mintRunner('run_create_collision');
    const created = await fixture.postCreate(
        runner,
        fixture.createBody({
            displayName: 'Orbit',
            nonce: 'create-collision',
        })
    );
    expect(created.status).toBe(200);
    expect(created.body.agent?.handle).toBe('orbit-2');
    expect(created.body).not.toHaveProperty('messageId');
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

test('a reused nonce with a different name, brief, or Project refuses before avatar generation', async () => {
    const runner = await fixture.mintRunner('run_create_request_conflict');
    const body = fixture.createBody({
        avatarConcept: 'a moonlit raccoon',
        brief: 'Own deliveries.',
        displayName: 'Tally',
        nonce: 'request-conflict',
    });
    expect((await fixture.postCreate(runner, body)).status).toBe(200);
    const spent = fixture.avatarRequests.length;
    for (const change of [
        { displayName: 'Tally Two' },
        { brief: 'Own finance.' },
        { project: 'GEN' },
    ]) {
        const refused = await fixture.postCreate(runner, { ...body, ...change });
        expect(refused.status).toBe(409);
        expect(refused.body.code).toBe('AGENT_CREATE_IDEMPOTENCY_CONFLICT');
    }
    expect(fixture.avatarRequests.length).toBe(spent);
    expect(await countAgentsNamed('Tally Two')).toBe(0);
});

test('a human-created Agent is queued one greeting wake in #all', async () => {
    const agentId = await fixture.createAgent('Beacon', 'beacon');

    expect(await readGreetings(agentId)).toEqual([
        { chatName: 'all', dedupeKey: `greeting:${agentId}`, state: 'queued' },
    ]);
});

test('an Agent-created Agent is queued one greeting wake, and a replay queues no second', async () => {
    const runner = await fixture.mintRunner('run_create_greeting');
    const body = fixture.createBody({ displayName: 'Herald', nonce: 'create-greeting' });

    const created = await fixture.postCreate(runner, body);
    const agentId = created.body.agent?.agentId ?? '';
    expect(created.status).toBe(200);
    expect(await readGreetings(agentId)).toEqual([
        { chatName: 'all', dedupeKey: `greeting:${agentId}`, state: 'queued' },
    ]);

    const replay = await fixture.postCreate(runner, body);
    expect(replay.body).toMatchObject({ idempotent: true });
    expect(await readGreetings(agentId)).toHaveLength(1);
});

test('existing Agents and Cove are never queued a greeting by creation', async () => {
    await fixture.createAgent('Signal', 'signal');

    expect(await readGreetings(fixture.orbitAgentId)).toHaveLength(1);
    expect(await readGreetings(fixture.coveAgentId)).toEqual([]);
});

test('an Agent-created Agent lives in its creator’s home, and creation refuses when that home is closed', async () => {
    const runner = await fixture.mintRunner('run_create_home_project');
    const creatorHome = (
        await fixture.owner.trpc.project.create.mutate({
            name: 'lodge',
            serverId: fixture.serverId,
        })
    ).chat.id;
    await fixture.harness.sql`
        update agents set home_project_id = ${creatorHome} where id = ${fixture.orbitAgentId}
    `;
    const created = await fixture.postCreate(
        runner,
        fixture.createBody({ displayName: 'Lodger', nonce: 'create-home-project' })
    );
    expect(created.status).toBe(200);
    expect(await homeOf(created.body.agent?.agentId ?? '')).toBe(creatorHome);

    await fixture.harness
        .sql`update chats set archived_at = now(), archived_by_user_id = ${fixture.ownerUserId} where id = ${creatorHome}`;
    const refused = await fixture.postCreate(
        runner,
        fixture.createBody({ displayName: 'Drifter', nonce: 'create-home-closed' })
    );
    await fixture.harness
        .sql`update chats set archived_at = null, archived_by_user_id = null where id = ${creatorHome}`;
    await fixture.harness.sql`
        update agents set home_project_id = ${fixture.channelId} where id = ${fixture.orbitAgentId}
    `;
    expect(refused.status).toBe(404);
    expect(JSON.stringify(refused.body)).toContain('Your Project is not open');
});

test('an archived target refuses the creation', async () => {
    const archived = await createTestProject(fixture.owner, {
        agentIds: [],
        name: 'retired-lane',
        serverId: fixture.serverId,
    });
    await fixture.owner.trpc.chat.archiveChannel.mutate({
        chatId: archived.id,
        serverId: fixture.serverId,
    });
    const runner = await fixture.mintRunner(
        'run_create_archived',
        fixture.orbitAgentId,
        archived.id
    );

    const refused = await fixture.postCreate(
        runner,
        fixture.createBody({
            displayName: 'Archived',
            nonce: 'create-archived',
            target: '#retired-lane',
        })
    );

    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({ code: 'TARGET_READ_ONLY' });
    expect(await countAgentsNamed('Archived')).toBe(0);
});

// WARNING: keep last; the gate stays closed for this Chat until the Agent reads it again.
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

async function readGreetings(agentId: string) {
    return await fixture.harness.sql`
        select chats.name as "chatName", agent_inbox.dedupe_key as "dedupeKey", agent_inbox.state
        from agent_inbox
        join chats on chats.id = agent_inbox.chat_id
        where agent_inbox.agent_id = ${agentId} and agent_inbox.source = 'greeting'
    `;
}

async function homeOf(agentId: string) {
    const [row] = (await fixture.harness.sql`
        select home_project_id from agents where id = ${agentId}
    `) as { home_project_id: string | null }[];
    return row?.home_project_id;
}

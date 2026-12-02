import { afterAll, beforeAll, expect, test } from 'bun:test';
import type { DecisionChangedEvent } from '@haus/api';
import { decisionChangedTopic } from '../src/realtime/topics.ts';
import { agentCreationFixture } from './agent-creation-fixture.ts';
import type { HausClient } from './haus-client.ts';
import { collectStream } from './realtime-stream.ts';
import { seedTaskAgent } from './task-agent.fixture.ts';

const fixture = agentCreationFixture();
const slug = 'agent-creation-hq';
const events: DecisionChangedEvent[] = [];
const listening = new AbortController();

beforeAll(() => {
    (async () => {
        for await (const delivery of decisionChangedTopic.subscribe(listening.signal)) {
            events.push(delivery.event);
        }
    })().catch(() => undefined);
});

afterAll(() => {
    listening.abort();
});

test('leaving or being removed closes only the Decisions addressed to that person', async () => {
    const bea = await join('user_decision_bea', 'bea@haus.test');
    const cass = await join('user_decision_cass', 'cass-decide@haus.test');
    const forBea = await seedDecision({ addressee: bea.userId, key: 'bea' });
    const forCass = await seedDecision({ addressee: cass.userId, key: 'cass' });
    const forOwner = await seedDecision({ key: 'owner-left' });

    await bea.client.trpc.member.leave.mutate({ confirmation: slug, serverId: fixture.serverId });
    expect(await readStatus(forBea)).toEqual(closed('addressee_left'));
    expect(await readStatus(forCass)).toEqual(open);

    await fixture.owner.trpc.member.remove.mutate({
        confirmation: slug,
        serverId: fixture.serverId,
        userId: cass.userId,
    });
    expect(await readStatus(forCass)).toEqual(closed('addressee_left'));
    expect(await readStatus(forOwner)).toEqual(open);
    expect(closedEvents()).toEqual(expect.arrayContaining([forBea, forCass]));
    expect(closedEvents()).not.toContain(forOwner);
    bea.client.close();
    cass.client.close();
});

test('a run still going after its Task is archived cannot open a Decision there', async () => {
    const task = await seedTaskAgent(fixture.harness, {
        captainId: fixture.orbitAgentId,
        computerId: fixture.computerId,
        projectId: fixture.channelId,
        serverId: fixture.serverId,
    });
    const runner = await fixture.mintRunner('run_late_decision', task.agentId, task.chatId, false);
    await fixture.harness.sql`update tasks set archived_at = now() where chat_id = ${task.chatId}`;
    const response = await fixture.post('/api/agent/decisions', runner, {
        addresseeHandle: 'ada',
        evidence: 'The patch passed review.',
        nonce: 'late-decision',
        options: ['Ship it', 'Wait'],
        question: 'Ship the fix today?',
        recommendedIndex: 0,
        target: `task:${task.shortId}`,
    });
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('TARGET_READ_ONLY');
    const [row] = (await fixture.harness.sql`
        select count(*)::int as count from decisions where chat_id = ${task.chatId}
    `) as { count: number }[];
    expect(row?.count).toBe(0);
});

test('archiving a Task closes its Decisions, and unarchiving does not reopen them', async () => {
    const { task } = await startTask(fixture.channelId, 'req-decision-archive');
    const inTask = await seedDecision({
        asker: task.agentId ?? '',
        chatId: task.chatId ?? '',
        key: 'task',
    });
    const inChannel = await seedDecision({ key: 'channel-beside-task' });

    const archived = await fixture.owner.trpc.task.archive.mutate({
        expectedVersion: task.version,
        serverId: fixture.serverId,
        taskId: task.id,
    });
    expect(await readStatus(inTask)).toEqual(closed('source_closed'));
    expect(await readStatus(inChannel)).toEqual(open);
    expect(closedEvents()).toContain(inTask);

    await fixture.owner.trpc.task.unarchive.mutate({
        expectedVersion: archived.task.version,
        serverId: fixture.serverId,
        taskId: task.id,
    });
    expect(await readStatus(inTask)).toEqual(closed('source_closed'));
});

test('archiving a Channel closes its Decisions, and unarchiving does not reopen them', async () => {
    const project = await createProject('DEC', 'decide');
    const inProject = await seedDecision({ chatId: project, key: 'project' });
    const elsewhere = await seedDecision({ key: 'channel-elsewhere' });

    const input = { chatId: project, serverId: fixture.serverId };
    await fixture.owner.trpc.chat.archiveChannel.mutate(input);
    expect(await readStatus(inProject)).toEqual(closed('source_closed'));
    expect(await readStatus(elsewhere)).toEqual(open);
    expect(closedEvents()).toContain(inProject);

    await fixture.owner.trpc.chat.unarchiveChannel.mutate(input);
    expect(await readStatus(inProject)).toEqual(closed('source_closed'));
});

test('deleting a Channel closes the Decisions in it and in its Tasks', async () => {
    const project = await createProject('DEL', 'doomed');
    const { task } = await startTask(project, 'req-decision-delete');
    const inProject = await seedDecision({ chatId: project, key: 'doomed' });
    const inTask = await seedDecision({
        asker: task.agentId ?? '',
        chatId: task.chatId ?? '',
        key: 'doomed-task',
    });
    const addressee = collectStream(fixture.owner.trpc.decision.onChanged, {
        serverId: fixture.serverId,
    });
    await addressee.started;

    await fixture.owner.trpc.chat.deleteChannel.mutate({
        chatId: project,
        confirmation: 'doomed',
        serverId: fixture.serverId,
    });
    expect(closedEvents()).toEqual(expect.arrayContaining([inProject, inTask]));
    const closing = (event: DecisionChangedEvent) =>
        event.change === 'closed' && [inProject, inTask].includes(event.decisionId);
    const heard = [await addressee.next(closing), await addressee.next(closing)];
    expect(heard.map((event) => event.decisionId).toSorted()).toEqual(
        [inProject, inTask].toSorted()
    );
    addressee.stop();
});

test('stopping the asker leaves its Decisions open; retiring it closes them', async () => {
    const fromPeer = await seedDecision({ asker: fixture.peerAgentId, key: 'peer' });
    const fromOrbit = await seedDecision({ key: 'orbit' });
    const agent = { agentId: fixture.peerAgentId, serverId: fixture.serverId };

    await fixture.owner.trpc.agent.stop.mutate(agent);
    expect(await readStatus(fromPeer)).toEqual(open);
    expect(closedEvents()).not.toContain(fromPeer);

    await fixture.owner.trpc.agent.delete.mutate({ ...agent, confirmation: 'Peer' });
    expect(await readStatus(fromPeer)).toEqual(closed('asker_retired'));
    expect(await readStatus(fromOrbit)).toEqual(open);
    expect(closedEvents()).toContain(fromPeer);
});

const open = { close_reason: null, status: 'open' };

function closed(reason: string) {
    return { close_reason: reason, status: 'closed' };
}

function closedEvents() {
    return events.filter((event) => event.change === 'closed').map((event) => event.decisionId);
}

async function join(subject: string, email: string) {
    const client: HausClient = await fixture.signIn(subject, [email]);
    const { token } = await fixture.owner.trpc.invitation.create.mutate({
        email,
        serverId: fixture.serverId,
    });
    await client.trpc.invitation.accept.mutate({ token });
    return { client, userId: await fixture.readUserId(subject) };
}

function startTask(projectId: string, requestId: string) {
    return fixture.owner.trpc.task.start.mutate({
        computerId: fixture.computerId,
        model: 'gpt-5.6-sol',
        projectId,
        prompt: `Work for ${requestId}`,
        requestId,
        serverId: fixture.serverId,
    });
}

async function createProject(key: string, name: string) {
    const project = await fixture.owner.trpc.project.create.mutate({
        key,
        name,
        serverId: fixture.serverId,
    });
    return project.chat.id;
}

async function seedDecision(input: {
    addressee?: string;
    asker?: string;
    chatId?: string;
    key: string;
}) {
    const id = `dcs_auto${input.key
        .replace(/[^a-z]/g, '')
        .padEnd(12, 'x')
        .slice(0, 12)}`;
    const messageId = `msg_dcs_auto_${input.key}`;
    const chatId = input.chatId ?? fixture.channelId;
    const asker = input.asker ?? fixture.orbitAgentId;
    const sql = fixture.harness.sql;
    const [chat] = (await sql`
        update chats set last_message_sequence = last_message_sequence + 1
        where server_id = ${fixture.serverId} and id = ${chatId}
        returning last_message_sequence
    `) as { last_message_sequence: number }[];
    await sql`
        insert into chat_messages (
            id, server_id, chat_id, author_agent_id, body_kind, content, nonce, sequence
        ) values (
            ${messageId}, ${fixture.serverId}, ${chatId}, ${asker}, 'decision',
            ${`Decision ${input.key}`}, ${messageId}, ${chat?.last_message_sequence ?? 0}
        )
    `;
    await sql`
        insert into decisions (
            id, server_id, chat_id, message_id, asker_agent_id, addressee_user_id,
            question, evidence, options, recommended_index
        ) values (
            ${id}, ${fixture.serverId}, ${chatId}, ${messageId}, ${asker},
            ${input.addressee ?? fixture.ownerUserId}, 'Ship the fix today?',
            'The patch passed review.', array['Ship it', 'Wait']::text[], 0
        )
    `;
    return id;
}

async function readStatus(id: string) {
    const [row] = (await fixture.harness.sql`
        select status, close_reason from decisions where id = ${id}
    `) as { close_reason: string | null; status: string }[];
    return row;
}

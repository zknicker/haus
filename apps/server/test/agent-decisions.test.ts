import { beforeAll, expect, test } from 'bun:test';
import { messageNotificationReason } from '@haus/api';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { decisionChangedTopic, messageCreatedTopic } from '../src/realtime/topics.ts';
import { agentCreationFixture } from './agent-creation.fixture.ts';
import { openCaptainChat } from './captain-chat.fixture.ts';
import { createTestChannel } from './channel.fixture.ts';
import { captureTopic } from './realtime-capture.ts';
import { seedTaskAgent } from './task-agent.fixture.ts';

const fixture = agentCreationFixture();
let orbit: { token: string };
let peer: { token: string };

beforeAll(async () => {
    orbit = await fixture.mintRunner('run_decisions_orbit');
    peer = await fixture.mintRunner('run_decisions_peer', fixture.peerAgentId);
});

function askBody(overrides: Record<string, unknown> = {}) {
    return {
        addresseeHandle: 'ada',
        evidence: 'Refunds doubled since the price change on Monday.',
        nonce: createOpaqueId('nonce'),
        options: ['Roll back the price', 'Hold for a week'],
        question: 'Roll back the price change?',
        recommendedIndex: 1,
        target: '#product',
        ...overrides,
    };
}

async function ask(runner: { token: string }, overrides: Record<string, unknown> = {}) {
    return await fixture.post('/api/agent/decisions', runner, askBody(overrides));
}

async function askOk(runner: { token: string }, overrides: Record<string, unknown> = {}) {
    const response = await ask(runner, overrides);
    expect(response.status).toBe(200);
    return response.body as unknown as {
        chatId: string;
        decision: { id: string; status: string };
        idempotent: boolean;
        messageId: string;
    };
}

async function readMessage(messageId: string) {
    const [row] = (await fixture.harness.sql`
        select body_kind, content, mentioned_user_ids from chat_messages where id = ${messageId}
    `) as { body_kind: string; content: string; mentioned_user_ids: string[] }[];
    return row;
}

test('a Decision in a Channel mentions its addressee and announces itself', async () => {
    const created = captureTopic(messageCreatedTopic);
    const changed = captureTopic(decisionChangedTopic);
    const receipt = await askOk(orbit);

    expect(receipt).toMatchObject({
        addresseeHandle: 'ada',
        idempotent: false,
        target: '#product',
    });
    expect(receipt.decision).toMatchObject({ recommendedIndex: 1, status: 'open' });
    const message = await readMessage(receipt.messageId);
    expect(message?.body_kind).toBe('decision');
    expect(message?.mentioned_user_ids).toEqual([fixture.ownerUserId]);
    expect(message?.content).toBe(
        [
            `[@ada](user://${fixture.ownerUserId}) **Roll back the price change?**`,
            'Refunds doubled since the price change on Monday.',
            '1. Roll back the price\n2. Hold for a week (recommended)',
        ].join('\n\n')
    );

    const event = await created.next((candidate) => candidate.messageId === receipt.messageId);
    expect(messageNotificationReason(event, fixture.ownerUserId)).toBe('mention');
    expect(await changed.next((candidate) => candidate.messageId === receipt.messageId)).toEqual({
        addresseeUserId: fixture.ownerUserId,
        change: 'opened',
        chatId: fixture.channelId,
        decisionId: receipt.decision.id,
        messageId: receipt.messageId,
        serverId: fixture.serverId,
    });
    created.stop();
    changed.stop();
});

test('a Captain asks in its own Captain chat', async () => {
    const chat = await openCaptainChat(fixture.owner, {
        agentId: fixture.orbitAgentId,
        serverId: fixture.serverId,
    });
    const runner = await fixture.mintRunner('run_decisions_captain', fixture.orbitAgentId, chat.id);
    const receipt = await askOk(runner, { target: 'captain:@orbit' });
    expect(receipt.chatId).toBe(chat.id);
    expect((await readMessage(receipt.messageId))?.mentioned_user_ids).toEqual([
        fixture.ownerUserId,
    ]);
});

test('a Task asks in its own Task chat', async () => {
    const task = await seedTaskAgent(fixture.harness, {
        captainId: fixture.orbitAgentId,
        computerId: fixture.computerId,
        projectId: fixture.projectId,
        serverId: fixture.serverId,
    });
    const runner = await fixture.mintRunner('run_decisions_task', task.agentId, task.chatId, false);
    const receipt = await askOk(runner, { target: `task:${task.shortId}` });
    expect(receipt.chatId).toBe(task.chatId);
    expect((await ask(runner, { target: '#product' })).body.code).toBe('INVALID_TARGET');
});

test('unreachable targets refuse with INVALID_TARGET', async () => {
    for (const target of ['#nowhere', '@ada', 'captain:@peer']) {
        const response = await ask(orbit, { target });
        expect(response.status).toBe(404);
        expect(response.body.code).toBe('INVALID_TARGET');
    }
});

test('asking in an archived channel opens the Decision and brings the channel back', async () => {
    const channel = await createTestChannel(fixture.owner, {
        agentIds: [fixture.orbitAgentId],
        name: 'decisions-archived',
        serverId: fixture.serverId,
    });
    const chat = { chatId: channel.id, serverId: fixture.serverId };
    await fixture.owner.trpc.chat.archiveChannel.mutate(chat);

    await askOk(orbit, { target: '#decisions-archived' });

    await expect(fixture.owner.trpc.chat.get.query(chat)).resolves.toMatchObject({
        archivedAt: null,
    });
});

test('an addressee who is not a human member refuses with a next action', async () => {
    for (const addresseeHandle of ['nobody', 'peer', 'orbit']) {
        const response = await ask(orbit, { addresseeHandle });
        expect(response.status).toBe(404);
        expect(response.body).toMatchObject({
            code: 'DECISION_ADDRESSEE_NOT_FOUND',
            message: `@${addresseeHandle} is not a person who can read #product.`,
            nextAction: 'Run haus server info --humans to see who can be addressed.',
        });
    }
});

test('invalid shapes and non-image media refuse with INVALID_ARG and write nothing', async () => {
    const before = await countDecisions();
    for (const overrides of [
        { options: ['Only one'] },
        { options: ['Same', 'Same'] },
        { recommendedIndex: 2 },
        { question: 'x'.repeat(81) },
        { options: ['A label\nwith a break', 'Other'] },
    ]) {
        const response = await ask(orbit, overrides);
        expect(response.status).toBe(400);
        expect(response.body.code).toBe('INVALID_ARG');
    }
    const textFile = await seedAgentAttachment('text/plain', 'notes.txt');
    const media = await ask(orbit, { attachmentIds: [textFile] });
    expect(media.status).toBe(400);
    expect(media.body).toMatchObject({
        code: 'INVALID_ARG',
        message: 'Decision media must be images.',
    });
    expect(await countDecisions()).toBe(before);

    const image = await seedAgentAttachment('image/png', 'chart.png');
    const withImage = await askOk(orbit, { attachmentIds: [image] });
    const [attached] = (await fixture.harness.sql`
        select message_id from attachments where id = ${image}
    `) as { message_id: string }[];
    expect(attached?.message_id).toBe(withImage.messageId);
});

test('a nonce replay returns the original; a different Decision under it conflicts', async () => {
    const body = askBody({ dueAt: '2026-12-10T17:00:00.000Z' });
    const first = await fixture.post('/api/agent/decisions', orbit, body);
    const again = await fixture.post('/api/agent/decisions', orbit, body);
    expect(again.status).toBe(200);
    expect(again.body).toMatchObject({ idempotent: true, messageId: first.body.messageId });

    const conflict = await fixture.post('/api/agent/decisions', orbit, {
        ...body,
        question: 'Raise the price instead?',
    });
    expect(conflict.status).toBe(409);
    expect(conflict.body.code).toBe('DECISION_IDEMPOTENCY_CONFLICT');
});

test('the Agent message view carries the decision field', async () => {
    const receipt = await askOk(orbit);
    const response = await fetch(
        new URL(`/api/agent/messages/${receipt.messageId}`, fixture.harness.url),
        { headers: { authorization: `Bearer ${orbit.token}` } }
    );
    const { message } = (await response.json()) as { message: Record<string, unknown> };
    expect(message.body_kind).toBe('decision');
    expect(message.decision).toEqual({
        addressee_handle: 'ada',
        answer_option_index: null,
        close_reason: null,
        due_at: null,
        evidence: 'Refunds doubled since the price change on Monday.',
        id: receipt.decision.id,
        options: ['Roll back the price', 'Hold for a week'],
        question: 'Roll back the price change?',
        recommended_index: 1,
        status: 'open',
    });
});

test('only the asker withdraws, only while open, and nothing is posted', async () => {
    const receipt = await askOk(orbit);
    const changed = captureTopic(decisionChangedTopic);
    const messagesBefore = await countMessages();

    const byPeer = await withdraw(peer, receipt.messageId);
    expect(byPeer.status).toBe(404);
    expect(byPeer.body.code).toBe('NOT_FOUND');

    const withdrawn = await withdraw(orbit, receipt.messageId);
    expect(withdrawn.status).toBe(200);
    expect(withdrawn.body).toMatchObject({
        decision: { id: receipt.decision.id, status: 'withdrawn' },
        target: '#product',
    });
    expect(await changed.next((event) => event.decisionId === receipt.decision.id)).toMatchObject({
        change: 'closed',
    });
    changed.stop();
    expect(await countMessages()).toBe(messagesBefore);

    const again = await withdraw(orbit, receipt.messageId.slice(4, 12));
    expect(again.status).toBe(409);
    expect(again.body).toMatchObject({
        code: 'DECISION_CLOSED',
        message: 'That Decision was already withdrawn.',
        nextAction: 'If the choice still matters, ask again with haus decision ask.',
    });
    expect((await withdraw(orbit, 'msg_missing')).body.code).toBe('NOT_FOUND');
});

test('a Decision over news the asker has not seen refuses as stale', async () => {
    await fixture.owner.trpc.chat.send.mutate({
        chatId: fixture.channelId,
        content: 'Actually, the refunds were a reporting bug.',
        nonce: 'decisions-stale-news',
        serverId: fixture.serverId,
    });
    const response = await ask(orbit);
    expect(response.status).toBe(409);
    expect(response.body.code).toBe('CHAT_VIEW_STALE');
});

async function withdraw(runner: { token: string }, messageId: string) {
    const response = await fixture.post('/api/agent/decisions/withdraw', runner, { messageId });
    return { body: response.body as { code?: string; message?: string }, status: response.status };
}

async function countDecisions() {
    const [row] = (await fixture.harness.sql`
        select count(*)::int as count from decisions where server_id = ${fixture.serverId}
    `) as { count: number }[];
    return row?.count ?? 0;
}

async function countMessages() {
    const [row] = (await fixture.harness.sql`
        select count(*)::int as count from chat_messages where chat_id = ${fixture.channelId}
    `) as { count: number }[];
    return row?.count ?? 0;
}

async function seedAgentAttachment(mediaType: string, filename: string) {
    const id = createOpaqueId('att');
    await fixture.harness.sql`
        insert into attachments (id, server_id, uploader_agent_id, filename, media_type, byte_size,
            sha256, state, ready_at, upload_nonce)
        values (${id}, ${fixture.serverId}, ${fixture.orbitAgentId}, ${filename}, ${mediaType}, 12,
            ${'a'.repeat(64)}, 'ready', now(), ${id})
    `;
    return id;
}

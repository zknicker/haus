import { afterAll, beforeAll, expect, test } from 'bun:test';
import { closeOpenDecisions } from '../src/decisions/close-open-decisions.ts';
import { connectHausDatabase, type HausConnection } from '../src/postgres/connection.ts';
import { testSqlAgentHome } from './agent-home.ts';
import { createHausClient, type HausClient } from './haus-client.ts';
import { type HausServerHarness, startHausServerHarness } from './haus-server-harness.ts';
import { createTestServer } from './server.fixture.ts';

const ada = 'agt_decision_ada';
const orbit = 'agt_decision_orbit';
const options = ['Roll back the price', 'Hold for a week'];

let chatId: string;
let connection: HausConnection;
let harness: HausServerHarness;
let owner: HausClient;
let ownerUserId: string;
let serverId: string;

beforeAll(async () => {
    harness = await startHausServerHarness();
    connection = await connectHausDatabase(harness.databaseUrl);
    owner = createHausClient(harness, await harness.humans.mintSessionToken('user_decisions'));
    const server = await createTestServer(owner, {
        displayName: 'Decision Server',
        slug: 'decision-server',
    });
    serverId = server.id;
    chatId = server.channels[0]?.id ?? '';
    const [member] = (await harness.sql`
        select user_id from server_memberships where server_id = ${serverId}
    `) as { user_id: string }[];
    ownerUserId = member?.user_id ?? '';
    const home = await testSqlAgentHome(harness.sql, serverId);
    await harness.sql`
        insert into agents (id, server_id, handle, display_name, home_timezone, home_project_id)
        values
            (${ada}, ${serverId}, 'decision-ada', 'Ada', 'America/New_York', ${home}),
            (${orbit}, ${serverId}, 'decision-orbit', 'Orbit', 'America/New_York', ${home})
    `;
});

afterAll(async () => {
    owner.close();
    await connection.close();
    await harness.close();
});

test('a Decision and its answer project through the chat message read', async () => {
    const decisionId = 'dcs_projection00000a';
    const messageId = await postMessage({ agentId: ada, bodyKind: 'decision', key: 'ask' });
    await insertDecision({ askerAgentId: ada, id: decisionId, messageId });

    const open = await readBody(messageId);
    expect(open).toMatchObject({
        decision: { id: decisionId, options, recommendedIndex: 0, status: 'open' },
        kind: 'decision',
    });

    const answerId = await postMessage({
        bodyKind: 'decision-reply',
        key: 'answer',
        replyTo: messageId,
        userId: ownerUserId,
    });
    await harness.sql`
        update decisions
        set status = 'answered', close_message_id = ${answerId}, answer_option_index = 1,
            closed_at = now()
        where id = ${decisionId}
    `;

    expect(await readBody(messageId)).toMatchObject({
        decision: { answerMessageId: answerId, answerOptionIndex: 1, status: 'answered' },
        kind: 'decision',
    });
    expect(await readBody(answerId)).toEqual({
        kind: 'decision-reply',
        reply: { decisionId, optionIndex: 1, outcome: 'answered' },
    });
});

test('the table refuses a close that breaks the status shape', async () => {
    const messageId = await postMessage({ agentId: ada, bodyKind: 'decision', key: 'shape' });
    await insertDecision({ askerAgentId: ada, id: 'dcs_shapecheck00000a', messageId });
    expect(await closeWithStatus('answered')).toMatch(/decisions_close_shape/);
    expect(await closeWithStatus('closed')).toMatch(/decisions_close_shape/);
});

test('closeOpenDecisions closes only open rows in scope and returns their events', async () => {
    const adaOpen = await seedDecision(ada, 'dcs_closeadaopen000a', 'open');
    const adaWithdrawn = await seedDecision(ada, 'dcs_closeadawdrawn0a', 'withdrawn');
    const orbitOpen = await seedDecision(orbit, 'dcs_closeorbitopen0a', 'open');

    const retired = await closeOpenDecisions(connection.db, serverId, {
        askerAgentId: ada,
        reason: 'asker_retired',
    });
    expect(retired.map(({ delivery }) => delivery.event)).toContainEqual({
        addresseeUserId: ownerUserId,
        change: 'closed',
        chatId,
        decisionId: adaOpen.id,
        messageId: adaOpen.messageId,
        serverId,
    });
    expect(retired.map(({ delivery }) => delivery.event.decisionId)).not.toContain(adaWithdrawn.id);
    expect(await readStatus(adaOpen.id)).toEqual({
        close_reason: 'asker_retired',
        status: 'closed',
    });
    expect(await readStatus(adaWithdrawn.id)).toEqual({ close_reason: null, status: 'withdrawn' });
    expect(await readStatus(orbitOpen.id)).toEqual({ close_reason: null, status: 'open' });

    const sourceClosed = await closeOpenDecisions(connection.db, serverId, {
        chatIds: [chatId],
        reason: 'source_closed',
    });
    expect(sourceClosed.map(({ delivery }) => delivery.event.decisionId)).toContain(orbitOpen.id);
    expect(await readStatus(orbitOpen.id)).toEqual({
        close_reason: 'source_closed',
        status: 'closed',
    });
    expect(
        await closeOpenDecisions(connection.db, serverId, {
            addresseeUserId: ownerUserId,
            reason: 'addressee_left',
        })
    ).toEqual([]);
    expect(await readStatus(adaOpen.id)).toEqual({
        close_reason: 'asker_retired',
        status: 'closed',
    });
});

async function seedDecision(askerAgentId: string, id: string, status: 'open' | 'withdrawn') {
    const messageId = await postMessage({ agentId: askerAgentId, bodyKind: 'decision', key: id });
    await insertDecision({ askerAgentId, id, messageId });
    if (status === 'withdrawn') {
        await harness.sql`
            update decisions set status = 'withdrawn', closed_at = now() where id = ${id}
        `;
    }
    return { id, messageId };
}

async function insertDecision(input: { askerAgentId: string; id: string; messageId: string }) {
    await harness.sql`
        insert into decisions (
            id, server_id, chat_id, message_id, asker_agent_id, addressee_user_id,
            question, evidence, options, recommended_index
        ) values (
            ${input.id}, ${serverId}, ${chatId}, ${input.messageId}, ${input.askerAgentId},
            ${ownerUserId}, 'Roll back the hoodie price?', 'ROAS fell to 1.4 after the change.',
            array[${options[0]}, ${options[1]}]::text[], 0
        )
    `;
}

async function postMessage(input: {
    agentId?: string;
    bodyKind: 'decision' | 'decision-reply';
    key: string;
    replyTo?: string;
    userId?: string;
}) {
    const id = `msg_dcs_${input.key}`;
    const [chat] = (await harness.sql`
        update chats set last_message_sequence = last_message_sequence + 1
        where server_id = ${serverId} and id = ${chatId}
        returning last_message_sequence
    `) as { last_message_sequence: number }[];
    await harness.sql`
        insert into chat_messages (
            id, server_id, chat_id, author_agent_id, author_user_id, body_kind, content, nonce,
            sequence, reply_to_message_id, reply_root_message_id
        ) values (
            ${id}, ${serverId}, ${chatId}, ${input.agentId ?? null}, ${input.userId ?? null},
            ${input.bodyKind}, ${`Decision ${input.key}`}, ${id},
            ${chat?.last_message_sequence ?? 0}, ${input.replyTo ?? null}, ${input.replyTo ?? null}
        )
    `;
    return id;
}

async function readBody(messageId: string) {
    const { messages } = await owner.trpc.chat.messages.query({ chatId, limit: 100, serverId });
    return messages.find((message) => message.id === messageId)?.body;
}

async function closeWithStatus(status: string) {
    try {
        await harness.sql`
            update decisions set status = ${status}, closed_at = now()
            where id = 'dcs_shapecheck00000a'
        `;
        return 'updated';
    } catch (error) {
        return String(error);
    }
}

async function readStatus(id: string) {
    const [row] = (await harness.sql`
        select status, close_reason from decisions where id = ${id}
    `) as { close_reason: string | null; status: string }[];
    return row;
}

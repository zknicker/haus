import { createHash } from 'node:crypto';
import { createOpaqueId } from '../src/postgres/opaque-id.ts';
import { testSqlAgentHome } from './agent-home.ts';
import type { HausClient } from './haus-client.ts';
import type { HausServerHarness } from './haus-server-harness.ts';
import { startTestTask } from './task-place-fixture.ts';

export const decisionOptions = ['Roll back the price', 'Hold for a week', 'Ask Tiny'];

export type DecisionPlace = Awaited<ReturnType<typeof seedDecisionPlace>>;

export async function seedDecisionPlace(
    harness: HausServerHarness,
    owner: HausClient,
    input: { ownerSubject: string; slug: string }
) {
    const { slug } = input;
    const server = await owner.trpc.server.create.mutate({ displayName: slug, slug });
    const serverId = server.id;
    const [all] = (await harness.sql`
        select id from chats where server_id = ${serverId} and is_all
    `) as { id: string }[];
    const allChatId = all?.id ?? '';
    const ownerUserId = harness.humans.userIdForSubject(input.ownerSubject);
    const task = await startTestTask(harness, owner, {
        channelId: allChatId,
        serverId,
        title: 'Fix the checkout',
    });
    const home = await testSqlAgentHome(harness.sql, serverId);
    const askerId = createOpaqueId('agt');
    const taskAgentId = createOpaqueId('agt');
    await harness.sql`
        insert into agents (id, server_id, kind, handle, display_name, home_timezone, home_project_id)
        values
            (${askerId}, ${serverId}, 'captain', 'orbit', 'Orbit', 'UTC', ${home}),
            (${taskAgentId}, ${serverId}, 'task', ${`task-${task.shortId}`}, 'Task', 'UTC', null)
    `;
    const computerId = createOpaqueId('cmp');
    await harness.sql`
        insert into computers (id, server_id, attached_by_user_id, credential_hash, health)
        values (${computerId}, ${serverId}, ${ownerUserId}, ${digest(computerId)}, 'healthy')
    `;
    await harness.sql`
        update tasks set agent_id = ${taskAgentId}, computer_id = ${computerId}, model = 'gpt-5.6-sol'
        where id = ${task.id}
    `;
    const captainChatId = createOpaqueId('cht');
    const channelId = createOpaqueId('cht');
    const hiddenChatId = createOpaqueId('cht');
    await harness.sql`
        insert into chats (id, server_id, kind, captain_agent_id, name) values
            (${captainChatId}, ${serverId}, 'captain', ${askerId}, null),
            (${channelId}, ${serverId}, 'channel', null, 'decisions'),
            (${hiddenChatId}, ${serverId}, 'channel', null, 'decisions-gone')
    `;
    const keyId = createOpaqueId('tky');
    await harness.sql`insert into task_keys (id, server_id, key) values (${keyId}, ${serverId}, 'DEC')`;
    await harness.sql`
        insert into projects (chat_id, server_id, task_key_id) values (${channelId}, ${serverId}, ${keyId})
    `;
    await harness.sql`update agents set home_project_id = ${channelId} where id = ${askerId}`;
    await harness.sql`
        insert into channel_participants (server_id, chat_id, user_id) values
            (${serverId}, ${channelId}, ${ownerUserId}),
            (${serverId}, ${hiddenChatId}, ${ownerUserId})
    `;
    return {
        allChatId,
        askerId,
        captainChatId,
        channelId,
        hiddenChatId,
        ownerUserId,
        serverId,
        task,
        taskAgentId,
    };
}

export async function seedOpenDecision(
    harness: HausServerHarness,
    at: DecisionPlace,
    input: { askerId: string; chatId: string; createdAt?: string }
) {
    const { askerId, chatId } = input;
    const id = createOpaqueId('dcs');
    const messageId = createOpaqueId('msg');
    const [chat] = (await harness.sql`
        update chats set last_message_sequence = last_message_sequence + 1
        where server_id = ${at.serverId} and id = ${chatId}
        returning last_message_sequence
    `) as { last_message_sequence: number }[];
    await harness.sql`
        insert into chat_messages (
            id, server_id, chat_id, author_agent_id, body_kind, content, nonce, sequence,
            reply_root_message_id, mentioned_user_ids
        ) values (
            ${messageId}, ${at.serverId}, ${chatId}, ${askerId}, 'decision',
            ${`[@Ada](user://${at.ownerUserId}) Roll back the hoodie price?`}, ${messageId},
            ${chat?.last_message_sequence ?? 0}, ${messageId}, array[${at.ownerUserId}]::text[]
        )
    `;
    await harness.sql`
        insert into decisions (
            id, server_id, chat_id, message_id, asker_agent_id, addressee_user_id,
            question, evidence, options, recommended_index, created_at
        ) values (
            ${id}, ${at.serverId}, ${chatId}, ${messageId}, ${askerId}, ${at.ownerUserId},
            'Roll back the hoodie price?', 'ROAS fell to 1.4 after the change.',
            array[${decisionOptions[0]}, ${decisionOptions[1]}, ${decisionOptions[2]}]::text[], 0,
            ${input.createdAt ?? new Date().toISOString()}
        )
    `;
    return { id, messageId };
}

function digest(value: string) {
    return createHash('sha256').update(value).digest('hex');
}

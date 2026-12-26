import type { AgentInboxItem } from '@haus/api';
import { inArray, sql } from 'drizzle-orm';
import { targetForChat } from '../agent-api/message-view.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable } from '../postgres/schema.ts';
import type * as store from './store.ts';

type AskedIn = NonNullable<AgentInboxItem['askedIn']>;

interface WaitingAsk {
    asked_chat_id: string;
    asked_message_id: string;
    item_id: string;
}

export async function readAskedIn(
    db: HausDatabase,
    rows: Pick<store.InboxItemRow, 'dedupeKey' | 'id' | 'serverId'>[]
) {
    const askedIn = new Map<string, AskedIn>();
    const items = rows.filter((row) => row.dedupeKey.startsWith('msg_'));
    const serverId = items[0]?.serverId;
    if (!serverId) {
        return askedIn;
    }
    const waiting = await listWaitingAsks(
        db,
        items.map((item) => item.id)
    );
    const targets = new Map<string, string>();
    for (const chatId of new Set(waiting.map((ask) => ask.asked_chat_id))) {
        targets.set(chatId, await targetForChat(db, serverId, chatId));
    }
    for (const ask of waiting) {
        const target = targets.get(ask.asked_chat_id);
        if (target) {
            askedIn.set(ask.item_id, { messageId: ask.asked_message_id, target });
        }
    }
    return askedIn;
}

export async function listWaitingAsks(db: HausDatabase, itemIds: string[]) {
    return (await db.execute(sql`
        select distinct on (${agentInboxTable.id})
            ${agentInboxTable.id} as item_id,
            asked.id as asked_message_id,
            asked.chat_id as asked_chat_id
        from ${agentInboxTable}
        join chat_messages answer
            on answer.server_id = ${agentInboxTable.serverId}
            and answer.id = ${agentInboxTable.dedupeKey}
        join chats channel
            on channel.server_id = answer.server_id
            and channel.id = answer.chat_id
            and channel.kind = 'channel'
        left join message_causes answers
            on answers.server_id = answer.server_id
            and answers.message_id = answer.id
        join chat_messages question
            on question.server_id = answer.server_id
            and question.id in (answer.reply_to_message_id, answers.asked_message_id)
            and question.author_agent_id = ${agentInboxTable.agentId}
        join message_causes ask
            on ask.server_id = question.server_id
            and ask.message_id = question.id
        join chat_messages asked
            on asked.server_id = ask.server_id
            and asked.id = ask.asked_message_id
            and asked.author_user_id is not null
            and asked.author_user_id is distinct from answer.author_user_id
        join chats asked_chat
            on asked_chat.server_id = asked.server_id
            and asked_chat.id = asked.chat_id
            and asked_chat.deleted_at is null
        where ${inArray(agentInboxTable.id, itemIds)}
            and not exists (
                select 1
                from chat_messages own
                where own.server_id = asked.server_id
                    and own.chat_id = asked.chat_id
                    and own.sequence > asked.sequence
                    and own.author_agent_id = question.author_agent_id
                    and (
                        (own.completes_reply and own.reply_to_message_id = asked.id)
                        or (asked_chat.kind = 'task' and ${answeredBefore})
                    )
            )
        order by
            ${agentInboxTable.id},
            (question.id = answer.reply_to_message_id) desc nulls last
    `)) as WaitingAsk[];
}

const answeredBefore = sql`
    exists (
        select 1
        from chat_messages earlier
        where earlier.server_id = question.server_id
            and earlier.chat_id = question.chat_id
            and earlier.sequence > question.sequence
            and earlier.author_agent_id is distinct from question.author_agent_id
            and earlier.created_at < own.created_at
            and (
                earlier.reply_to_message_id = question.id
                or exists (
                    select 1
                    from message_causes reason
                    where reason.server_id = earlier.server_id
                        and reason.message_id = earlier.id
                        and reason.asked_message_id = question.id
                )
            )
    )
`;

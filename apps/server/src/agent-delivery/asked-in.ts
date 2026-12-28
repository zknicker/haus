import type { AgentInboxItem } from '@haus/api';
import { sql } from 'drizzle-orm';
import { targetForChat } from '../agent-api/message-view.ts';
import { replyTarget } from '../agent-api/resolve-target.ts';
import type { HausDatabase } from '../postgres/connection.ts';

type AskedIn = NonNullable<AgentInboxItem['askedIn']>;

interface Answers {
    agentId: string;
    messageIds: readonly string[];
    serverId: string;
}

interface OpenAsk {
    answer_id: string;
    asked_by_handle: string | null;
    asked_chat_id: string;
    asked_message_id: string;
    waits: boolean;
}

export async function readAskedIn(db: HausDatabase, answers: Answers) {
    const latestAnswer = new Map<string, OpenAsk>();
    for (const ask of await listOpenAsks(db, answers)) {
        if (ask.waits) {
            latestAnswer.set(ask.asked_message_id, ask);
        }
    }
    const askedIn = new Map<string, AskedIn>();
    for (const ask of latestAnswer.values()) {
        askedIn.set(ask.answer_id, {
            messageId: ask.asked_message_id,
            target: replyTarget(
                {
                    sender: {
                        description: null,
                        handle: ask.asked_by_handle,
                        type: ask.asked_by_handle ? 'agent' : 'human',
                    },
                },
                await targetForChat(db, answers.serverId, ask.asked_chat_id)
            ),
        });
    }
    return askedIn;
}

export async function listOpenAsks(db: HausDatabase, { agentId, messageIds, serverId }: Answers) {
    if (messageIds.length === 0) {
        return [];
    }
    return (await db.execute(sql`
        select
            answer.id as answer_id,
            asked.id as asked_message_id,
            asked.chat_id as asked_chat_id,
            (
                select asker.handle from agents asker
                where asker.server_id = asked.server_id
                    and asker.id = asked.author_agent_id
                    and asker.retired_at is null
            ) as asked_by_handle,
            coalesce(asked.author_user_id, asked.author_agent_id)
                    is distinct from coalesce(answer.author_user_id, answer.author_agent_id)
                and (
                    asked.author_user_id is not null
                    or (
                        asked.author_agent_id is not null
                        and (asked.chat_id <> answer.chat_id or place.kind = 'captain')
                    )
                ) as waits
        from chat_messages answer
        join chats place
            on place.server_id = answer.server_id
            and place.id = answer.chat_id
            and place.kind in ('captain', 'channel')
        left join message_causes answers
            on answers.server_id = answer.server_id
            and answers.message_id = answer.id
        join chat_messages question
            on question.server_id = answer.server_id
            and question.id = coalesce(answer.reply_to_message_id, answers.asked_message_id)
            and question.author_agent_id = ${agentId}
        join message_causes ask
            on ask.server_id = question.server_id
            and ask.message_id = question.id
        join chat_messages asked
            on asked.server_id = ask.server_id
            and asked.id = ask.asked_message_id
        join chats asked_chat
            on asked_chat.server_id = asked.server_id
            and asked_chat.id = asked.chat_id
            and asked_chat.deleted_at is null
        where answer.server_id = ${serverId}
            and answer.id in (${sql.join(
                messageIds.map((id) => sql`${id}`),
                sql`, `
            )})
            and answer.author_agent_id is distinct from ${agentId}
            and not exists (
                select 1
                from chat_messages own
                where own.server_id = asked.server_id
                    and own.author_agent_id = ${agentId}
                    and own.completes_reply
                    and (asked.author_user_id is not null or asked_chat.kind = 'channel')
                    and own.chat_id = asked.chat_id
                    and own.sequence > asked.sequence
                    and coalesce(own.reply_to_message_id, asked.id) = asked.id
            )
            and not exists (
                select 1
                from message_causes answered
                join chat_messages own
                    on own.server_id = answered.server_id
                    and own.id = answered.message_id
                    and own.author_agent_id = ${agentId}
                    and own.completes_reply
                join chats asker_chat
                    on asker_chat.server_id = own.server_id
                    and asker_chat.id = own.chat_id
                    and asker_chat.captain_agent_id = asked.author_agent_id
                where answered.server_id = asked.server_id
                    and answered.asked_message_id = asked.id
            )
        order by answer.created_at, answer.sequence
    `)) as OpenAsk[];
}

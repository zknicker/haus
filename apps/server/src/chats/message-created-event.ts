import { sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { messageCreatedTopic } from '../realtime/topics.ts';

export async function prepareMessageCreatedEvent(
    db: Pick<HausDatabase, 'execute'>,
    message: {
        asked?: { chatId: string; messageId: string } | null;
        authorAgentId: string | null;
        authorUserId: string | null;
        chatId: string;
        id: string;
        mentionedUserIds: string[];
        progress: boolean;
        sequence: number;
        serverId: string;
    },
    replyToAuthorUserId: string | null,
    notifiedUserIds: string[] = []
) {
    const conversation = await readConversation(db, {
        chatId: message.chatId,
        serverId: message.serverId,
    });
    return messageCreatedTopic.prepare({
        ...(message.asked ? { asked: message.asked } : {}),
        authorUserId: message.authorUserId,
        betweenCaptains:
            conversation.kind === 'captain' &&
            message.authorAgentId !== null &&
            message.authorAgentId !== conversation.captainAgentId,
        chatId: message.chatId,
        conversationKind: conversation.kind,
        mentionedUserIds: message.mentionedUserIds,
        messageId: message.id,
        notifiedUserIds,
        progress: message.progress,
        replyToAuthorUserId,
        sequence: message.sequence,
        serverId: message.serverId,
        taskId: conversation.taskId,
        taskOriginAuthorUserId: conversation.originAuthorUserId,
    });
}

async function readConversation(
    db: Pick<HausDatabase, 'execute'>,
    input: { chatId: string; serverId: string }
) {
    const rows = (await db.execute(sql`
        select case chat.kind when 'task' then 'channel' else chat.kind end as kind,
            chat.captain_agent_id as captain_agent_id,
            task.id as task_id,
            origin.author_user_id as origin_author_user_id
        from chats chat
        left join tasks task
            on task.server_id = chat.server_id and task.chat_id = chat.id
        left join chat_messages origin
            on origin.server_id = task.server_id
            and origin.chat_id = task.origin_chat_id
            and origin.id = task.origin_message_id
        where chat.server_id = ${input.serverId} and chat.id = ${input.chatId}
    `)) as Array<{
        captain_agent_id: string | null;
        kind: string;
        origin_author_user_id: string | null;
        task_id: string | null;
    }>;
    const kind = rows[0]?.kind;
    if (kind !== 'channel' && kind !== 'dm' && kind !== 'captain') {
        throw new Error(`Chat ${input.chatId} has no Channel, DM or Captain chat conversation.`);
    }
    return {
        captainAgentId: rows[0]?.captain_agent_id ?? null,
        kind,
        originAuthorUserId: rows[0]?.origin_author_user_id ?? null,
        taskId: rows[0]?.task_id ?? null,
    } satisfies {
        captainAgentId: string | null;
        kind: 'captain' | 'channel' | 'dm';
        originAuthorUserId: string | null;
        taskId: string | null;
    };
}

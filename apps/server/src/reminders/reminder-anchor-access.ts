import { and, eq, or, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable, chatsTable } from '../postgres/schema.ts';

export class ReminderAnchorAccessError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'ReminderAnchorAccessError';
    }
}

export interface AgentAnchorInput {
    agentId: string;
    anchorChatId: string;
    anchorMessageId: string | null;
    serverId: string;
}

export async function requireAgentAnchor(
    db: Pick<HausDatabase, 'select'>,
    input: AgentAnchorInput
) {
    const access = await readAgentAnchorAccess(db, input);
    if (access.kind === 'missing') {
        throw new ReminderAnchorAccessError('The reminder anchor is not a message in this Server.');
    }
    if (access.kind === 'denied') {
        throw new ReminderAnchorAccessError('The reminder author cannot access the anchor Chat.');
    }
    return access.anchor;
}

export async function agentCanAccessAnchor(
    db: Pick<HausDatabase, 'select'>,
    input: AgentAnchorInput
): Promise<boolean> {
    return (await readAgentAnchorAccess(db, input)).kind === 'ok';
}

async function readAgentAnchorAccess(db: Pick<HausDatabase, 'select'>, input: AgentAnchorInput) {
    const anchor = input.anchorMessageId
        ? await readMessageAnchor(db, { ...input, anchorMessageId: input.anchorMessageId })
        : await readChatAnchor(db, input);
    if (!anchor) {
        return { kind: 'missing' as const };
    }
    if (
        anchor.deletedAt ||
        anchor.chatKind === 'dm' ||
        (anchor.chatKind === 'captain' && anchor.captainAgentId !== input.agentId)
    ) {
        return { kind: 'denied' as const };
    }
    return { kind: 'ok' as const, anchor };
}

async function readMessageAnchor(
    db: Pick<HausDatabase, 'select'>,
    input: { anchorChatId: string; anchorMessageId: string; serverId: string }
) {
    const [anchor] = await db
        .select({
            chatKind: chatsTable.kind,
            deletedAt: chatsTable.deletedAt,
            captainAgentId: chatsTable.captainAgentId,
            messageId: chatMessagesTable.id,
        })
        .from(chatsTable)
        .innerJoin(
            chatMessagesTable,
            and(
                eq(chatMessagesTable.serverId, chatsTable.serverId),
                eq(chatMessagesTable.id, input.anchorMessageId),
                or(
                    eq(chatMessagesTable.chatId, chatsTable.id),
                    and(
                        eq(chatsTable.kind, 'task'),
                        sql`exists (
                            select 1 from tasks task
                            where task.server_id = ${chatsTable.serverId}
                                and task.chat_id = ${chatsTable.id}
                                and task.origin_chat_id = ${chatMessagesTable.chatId}
                                and task.origin_message_id = ${chatMessagesTable.id}
                        )`
                    )
                )
            )
        )
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.anchorChatId)))
        .limit(1);
    return anchor ?? null;
}

async function readChatAnchor(
    db: Pick<HausDatabase, 'select'>,
    input: { anchorChatId: string; serverId: string }
) {
    const [anchor] = await db
        .select({
            chatKind: chatsTable.kind,
            deletedAt: chatsTable.deletedAt,
            captainAgentId: chatsTable.captainAgentId,
            messageId: chatsTable.id,
        })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.anchorChatId)))
        .limit(1);
    return anchor ?? null;
}

import { and, eq, isNotNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, chatsTable } from '../postgres/schema.ts';
import {
    type AttributedMessageCause,
    MessageCauseError,
    resolveMessageCause,
} from './message-cause.ts';

export async function resolveAgentMessageCause(
    db: HausDatabase,
    input: { agentId: string; cause?: string; chatId: string; runId: string; serverId: string }
) {
    if (!input.cause) {
        return await inferMessageCause(db, input);
    }
    return {
        attribution: 'explicit',
        fire: await resolveMessageCause(db, {
            agentId: input.agentId,
            cause: input.cause,
            serverId: input.serverId,
        }),
    } satisfies AttributedMessageCause | undefined;
}

export async function inferMessageCause(
    db: HausDatabase,
    input: { agentId: string; chatId: string; runId: string; serverId: string }
) {
    const served = await db
        .select({ dedupeKey: agentInboxTable.dedupeKey, chatId: agentInboxTable.chatId })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, input.serverId),
                eq(agentInboxTable.agentId, input.agentId),
                eq(agentInboxTable.runId, input.runId),
                isNotNull(agentInboxTable.servedAt)
            )
        )
        .limit(2);
    const [item] = served;
    if (
        !item ||
        item.dedupeKey.startsWith('trf_insight_') ||
        served.length !== 1 ||
        !isFireIdentity(item.dedupeKey)
    ) {
        return undefined;
    }
    if (!(item.chatId && (await answeredChatIds(db, input)).includes(item.chatId))) {
        return undefined;
    }
    try {
        return {
            attribution: 'inferred',
            fire: await resolveMessageCause(db, {
                agentId: input.agentId,
                cause: item.dedupeKey,
                serverId: input.serverId,
            }),
        } satisfies AttributedMessageCause | undefined;
    } catch (cause) {
        if (cause instanceof MessageCauseError) {
            return undefined;
        }
        throw cause;
    }
}

function isFireIdentity(dedupeKey: string) {
    return dedupeKey.startsWith('trf_') || dedupeKey.startsWith('rmf_');
}

async function answeredChatIds(db: HausDatabase, input: { chatId: string; serverId: string }) {
    const [chat] = await db
        .select({ kind: chatsTable.kind, parentChatId: chatsTable.parentChatId })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)))
        .limit(1);
    if (chat?.kind === 'task' && chat.parentChatId) {
        return [input.chatId, chat.parentChatId];
    }
    return [input.chatId];
}

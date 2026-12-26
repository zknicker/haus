import { and, eq, isNotNull } from 'drizzle-orm';
import { findAgentMessage } from '../agent-api/message-read.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, chatMessagesTable, chatsTable } from '../postgres/schema.ts';
import {
    type AttributedMessageCause,
    askedMessageCause,
    MessageCauseError,
    resolveMessageCause,
} from './message-cause.ts';

interface RunPost {
    agentId: string;
    chatId: string;
    runId: string;
    serverId: string;
}

export async function resolveAgentMessageCause(
    db: HausDatabase,
    input: RunPost & { cause?: string; from?: string }
) {
    if (input.cause && input.from) {
        throw new MessageCauseError('Use --cause or --from, not both.');
    }
    if (input.from) {
        return {
            attribution: 'explicit',
            source: askedMessageCause(await findAgentMessage(db, input, input.from)),
        } satisfies AttributedMessageCause | undefined;
    }
    if (!input.cause) {
        return await inferMessageCause(db, input);
    }
    return {
        attribution: 'explicit',
        source: await resolveMessageCause(db, {
            agentId: input.agentId,
            cause: input.cause,
            serverId: input.serverId,
        }),
    } satisfies AttributedMessageCause | undefined;
}

export async function inferMessageCause(db: HausDatabase, input: RunPost) {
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
    if (!item || served.length !== 1) {
        return undefined;
    }
    if (item.dedupeKey.startsWith('msg_')) {
        return await inferAskedMessage(db, input, item.dedupeKey);
    }
    return item.chatId === input.chatId && isFireIdentity(item.dedupeKey)
        ? await inferFire(db, input, item.dedupeKey)
        : undefined;
}

async function inferAskedMessage(db: HausDatabase, input: RunPost, messageId: string) {
    const [channel] = await db
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.id, input.chatId),
                eq(chatsTable.kind, 'channel')
            )
        )
        .limit(1);
    if (!channel) {
        return undefined;
    }
    const [asked] = await db
        .select({ chatId: chatMessagesTable.chatId, id: chatMessagesTable.id })
        .from(chatMessagesTable)
        .where(
            and(eq(chatMessagesTable.serverId, input.serverId), eq(chatMessagesTable.id, messageId))
        )
        .limit(1);
    return asked
        ? ({
              attribution: 'inferred',
              source: askedMessageCause(asked),
          } satisfies AttributedMessageCause)
        : undefined;
}

async function inferFire(db: HausDatabase, input: RunPost, fireId: string) {
    try {
        return {
            attribution: 'inferred',
            source: await resolveMessageCause(db, {
                agentId: input.agentId,
                cause: fireId,
                serverId: input.serverId,
            }),
        } satisfies AttributedMessageCause;
    } catch (cause) {
        if (cause instanceof MessageCauseError) {
            return undefined;
        }
        throw cause;
    }
}

function isFireIdentity(dedupeKey: string) {
    return (
        (dedupeKey.startsWith('trf_') && !dedupeKey.startsWith('trf_insight_')) ||
        dedupeKey.startsWith('rmf_')
    );
}

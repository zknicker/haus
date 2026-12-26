import { and, eq, isNotNull } from 'drizzle-orm';
import { findAgentMessage } from '../agent-api/message-read.ts';
import { listWaitingAsks } from '../agent-delivery/asked-in.ts';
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
        .select({
            chatId: agentInboxTable.chatId,
            dedupeKey: agentInboxTable.dedupeKey,
            id: agentInboxTable.id,
        })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, input.serverId),
                eq(agentInboxTable.agentId, input.agentId),
                eq(agentInboxTable.runId, input.runId),
                isNotNull(agentInboxTable.servedAt)
            )
        );
    if (served.every((item) => item.dedupeKey.startsWith('msg_'))) {
        return await inferAskedMessage(db, input, served);
    }
    const [item] = served;
    return item && served.length === 1 && item.chatId === input.chatId && isFire(item.dedupeKey)
        ? await inferFire(db, input, item.dedupeKey)
        : undefined;
}

async function inferAskedMessage(
    db: HausDatabase,
    input: RunPost,
    items: { dedupeKey: string; id: string }[]
) {
    if (items.length === 0 || !(await isChannel(db, input))) {
        return undefined;
    }
    const waiting = await listWaitingAsks(
        db,
        items.map((item) => item.id)
    );
    const askedByItem = new Map(waiting.map((ask) => [ask.item_id, ask.asked_message_id]));
    const [messageId, ...others] = new Set(
        items.map((item) => askedByItem.get(item.id) ?? item.dedupeKey)
    );
    if (!messageId || others.length > 0) {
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

async function isChannel(db: HausDatabase, input: { chatId: string; serverId: string }) {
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
    return channel !== undefined;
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

function isFire(dedupeKey: string) {
    return (
        (dedupeKey.startsWith('trf_') && !dedupeKey.startsWith('trf_insight_')) ||
        dedupeKey.startsWith('rmf_')
    );
}

import { and, desc, eq, exists, inArray, isNotNull, ne, or, sql } from 'drizzle-orm';
import { findAgentMessage } from '../agent-api/message-read.ts';
import { listOpenAsks } from '../agent-delivery/asked-in.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentInboxExactVisibilityTable,
    agentInboxTable,
    chatMessagesTable,
    chatsTable,
} from '../postgres/schema.ts';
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
    const shown = await listShownItems(db, input);
    if (shown.every((item) => item.dedupeKey.startsWith('msg_'))) {
        return await inferAskedMessage(
            db,
            input,
            shown.map((item) => item.dedupeKey)
        );
    }
    const [item] = shown;
    return item && shown.length === 1 && item.chatId === input.chatId && isFire(item.dedupeKey)
        ? await inferFire(db, input, item.dedupeKey)
        : undefined;
}

async function listShownItems(db: HausDatabase, input: RunPost) {
    const shownInRun = db
        .select({ messageId: agentInboxExactVisibilityTable.messageId })
        .from(agentInboxExactVisibilityTable)
        .where(
            and(
                eq(agentInboxExactVisibilityTable.serverId, agentInboxTable.serverId),
                eq(agentInboxExactVisibilityTable.agentId, agentInboxTable.agentId),
                eq(agentInboxExactVisibilityTable.messageId, agentInboxTable.dedupeKey),
                eq(agentInboxExactVisibilityTable.servedRunId, input.runId)
            )
        );
    const offeredToRun = or(
        eq(agentInboxTable.runId, input.runId),
        eq(agentInboxTable.noticeRunId, input.runId)
    );
    return await db
        .select({ chatId: agentInboxTable.chatId, dedupeKey: agentInboxTable.dedupeKey })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, input.serverId),
                eq(agentInboxTable.agentId, input.agentId),
                or(
                    and(
                        eq(agentInboxTable.runId, input.runId),
                        isNotNull(agentInboxTable.servedAt)
                    ),
                    and(offeredToRun, exists(shownInRun))
                )
            )
        );
}

async function inferAskedMessage(db: HausDatabase, input: RunPost, shownIds: string[]) {
    if (shownIds.length === 0 || !(await postsAway(db, input))) {
        return undefined;
    }
    const openAsks = await listOpenAsks(db, { ...input, messageIds: shownIds });
    const askedByAnswer = new Map(openAsks.map((ask) => [ask.answer_id, ask.asked_message_id]));
    const asked = await db
        .select({
            author: sql<string>`coalesce(${chatMessagesTable.authorUserId}, ${chatMessagesTable.authorAgentId})`,
            chatId: chatMessagesTable.chatId,
            id: chatMessagesTable.id,
        })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, input.serverId),
                inArray(
                    chatMessagesTable.id,
                    shownIds.map((id) => askedByAnswer.get(id) ?? id)
                )
            )
        )
        .orderBy(desc(chatMessagesTable.sequence));
    const [latest] = asked;
    return latest &&
        asked.every(({ author, chatId }) => author === latest.author && chatId === latest.chatId)
        ? ({
              attribution: 'inferred',
              source: askedMessageCause(latest),
          } satisfies AttributedMessageCause)
        : undefined;
}

async function postsAway(db: HausDatabase, input: RunPost) {
    const [chat] = await db
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(
            and(
                eq(chatsTable.serverId, input.serverId),
                eq(chatsTable.id, input.chatId),
                or(
                    eq(chatsTable.kind, 'channel'),
                    and(
                        eq(chatsTable.kind, 'captain'),
                        ne(chatsTable.captainAgentId, input.agentId)
                    )
                )
            )
        )
        .limit(1);
    return chat !== undefined;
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

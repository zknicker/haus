import { and, desc, eq, gt, ilike, lt, sql } from 'drizzle-orm';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatMessagesTable, chatsTable } from '../postgres/schema.ts';
import {
    messageSelection,
    targetForChat,
    toAgentMessages,
    visibleChatSql,
} from './message-view.ts';
import { AgentTargetError, resolveAgentTarget } from './resolve-target.ts';

const messageChat = and(
    eq(chatsTable.serverId, chatMessagesTable.serverId),
    eq(chatsTable.id, chatMessagesTable.chatId)
);

export async function resolveAgentMessage(db: HausDatabase, runner: ResolvedRunner, id: string) {
    const row = await findAgentMessage(db, runner, id);
    return (await toAgentMessages(db, runner.serverId, [row]))[0];
}

export async function findAgentMessage(
    db: HausDatabase,
    runner: Pick<ResolvedRunner, 'agentId' | 'serverId'>,
    id: string
) {
    const rows = await db
        .select(messageSelection)
        .from(chatMessagesTable)
        .innerJoin(chatsTable, messageChat)
        .where(
            and(
                visibleChatSql(runner),
                id.startsWith('msg_')
                    ? eq(chatMessagesTable.id, id)
                    : ilike(chatMessagesTable.id, `msg_${escapeLike(id)}%`)
            )
        )
        .limit(2);
    const [row] = rows;
    if (!row || rows.length > 1) {
        throw new AgentTargetError(
            row ? 'That message id is ambiguous.' : 'That message does not exist.'
        );
    }
    return row;
}

export async function searchAgentMessages(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: {
        after?: Date;
        before?: Date;
        limit: number;
        offset: number;
        query: string;
        sender?: string;
        sort: 'recent' | 'relevance';
        target?: string;
    }
) {
    const targetChatId = input.target
        ? await resolveAgentTarget(db, runner, input.target)
        : undefined;
    const rows = await db
        .select(messageSelection)
        .from(chatMessagesTable)
        .innerJoin(chatsTable, messageChat)
        .leftJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, chatMessagesTable.serverId),
                eq(agentsTable.id, chatMessagesTable.authorAgentId)
            )
        )
        .where(
            and(
                eq(chatMessagesTable.serverId, runner.serverId),
                targetChatId ? eq(chatMessagesTable.chatId, targetChatId) : visibleChatSql(runner),
                sql`${chatMessagesTable.searchVector}
                    @@ websearch_to_tsquery('simple', ${input.query})`,
                input.sender ? eq(agentsTable.handle, stripAt(input.sender)) : undefined,
                input.after ? gt(chatMessagesTable.createdAt, input.after) : undefined,
                input.before ? lt(chatMessagesTable.createdAt, input.before) : undefined
            )
        )
        .orderBy(
            input.sort === 'relevance'
                ? desc(
                      sql`ts_rank(${chatMessagesTable.searchVector},
                          websearch_to_tsquery('simple', ${input.query}))`
                  )
                : desc(chatMessagesTable.createdAt),
            desc(chatMessagesTable.id)
        )
        .offset(input.offset)
        .limit(input.limit);
    const messages = await toAgentMessages(db, runner.serverId, rows);
    return await Promise.all(
        messages.map(async (message) => ({
            ...message,
            target: await targetForChat(db, runner.serverId, message.chat_id),
        }))
    );
}

export async function requireAgentChatAccess(
    db: HausDatabase,
    runner: ResolvedRunner,
    chatId: string
) {
    const [chat] = await db
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(and(eq(chatsTable.id, chatId), visibleChatSql(runner)))
        .limit(1);
    if (!chat) {
        throw new AgentTargetError();
    }
}

function escapeLike(value: string) {
    return value.replaceAll(/[\\%_]/gu, '\\$&');
}

function stripAt(value: string) {
    return value.startsWith('@') ? value.slice(1) : value;
}

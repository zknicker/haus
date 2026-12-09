import { and, asc, desc, eq, inArray, lte } from 'drizzle-orm';
import { mentionedAgentIds } from '../chats/reply-subscriptions.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatMessagesTable, usersTable } from '../postgres/schema.ts';
import type { readRoutingAgents } from './context.ts';
import type { RoutingState } from './jev.ts';

type RoutingAgent = Awaited<ReturnType<typeof readRoutingAgents>>[number];

export async function readRoutingState(
    db: HausDatabase,
    input: {
        serverId: string;
        chatId: string;
        sequence: number;
        authorId: string;
        content: string;
        agents: RoutingAgent[];
        eligibleAgentIds: string[];
        memberHumanIds?: string[];
        explicitAgentIds?: string[];
        allowEmptyHistory?: boolean;
    }
) {
    const rows = await db
        .select({
            id: chatMessagesTable.id,
            authorAgentId: chatMessagesTable.authorAgentId,
            authorUserId: chatMessagesTable.authorUserId,
            content: chatMessagesTable.content,
            createdAt: chatMessagesTable.createdAt,
            replyToMessageId: chatMessagesTable.replyToMessageId,
        })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, input.serverId),
                eq(chatMessagesTable.chatId, input.chatId),
                lte(chatMessagesTable.sequence, input.sequence)
            )
        )
        .orderBy(desc(chatMessagesTable.sequence))
        .limit(16);
    if (
        !(rows.length || input.allowEmptyHistory) ||
        rows.reduce((size, row) => size + row.content.length, input.content.length) > 24_000
    ) {
        return null;
    }
    const authors = [...rows, ...(await readReplyParents(db, input, rows))];
    const authorIds = new Map(
        authors.map((row) => [row.id, row.authorAgentId ?? row.authorUserId])
    );
    const humanIds = [
        ...new Set([
            input.authorId,
            ...(input.memberHumanIds ?? []),
            ...authors.flatMap((row) => (row.authorUserId ? [row.authorUserId] : [])),
        ]),
    ];
    const humans = await db
        .select({ id: usersTable.id, name: usersTable.displayName })
        .from(usersTable)
        .where(inArray(usersTable.id, humanIds));
    const agents = [...input.agents, ...(await readAuthorAgents(db, input, authors))];
    const now = Date.now();
    const history: RoutingState['history'] = [];
    for (const row of [...rows].reverse()) {
        const authorId = authorIds.get(row.id);
        const replyAuthorId = row.replyToMessageId && authorIds.get(row.replyToMessageId);
        if (!authorId || (row.replyToMessageId && !replyAuthorId)) {
            return null;
        }
        history.push({
            id: row.id,
            authorId,
            text: row.content,
            secondsBeforeCurrent: Math.max(0, Math.floor((now - row.createdAt.getTime()) / 1000)),
            explicitAgentIds: [...mentionedAgentIds(row.content, agents)],
            ...(row.replyToMessageId && replyAuthorId
                ? { replyTo: { messageId: row.replyToMessageId, authorId: replyAuthorId } }
                : {}),
        });
    }
    return {
        channel: {
            id: input.chatId,
            name: null,
            participants: [
                ...agents.map((agent) => ({
                    id: agent.id,
                    name: agent.name,
                    description: agent.description,
                    kind: 'agent' as const,
                })),
                ...humans.map((human) => ({ ...human, kind: 'human' as const })),
            ],
        },
        eligibleAgentIds: input.eligibleAgentIds,
        history,
        currentMessage: {
            authorId: input.authorId,
            text: input.content,
            explicitAgentIds: input.explicitAgentIds ?? [],
            replyRecipientAgentIds: [],
        },
    } satisfies RoutingState;
}

async function readReplyParents(
    db: HausDatabase,
    scope: { serverId: string; chatId: string },
    rows: { id: string; replyToMessageId: string | null }[]
) {
    const loaded = new Set(rows.map((row) => row.id));
    const parentIds = [
        ...new Set(
            rows.flatMap((row) =>
                row.replyToMessageId && !loaded.has(row.replyToMessageId)
                    ? [row.replyToMessageId]
                    : []
            )
        ),
    ];
    if (parentIds.length === 0) {
        return [];
    }
    return await db
        .select({
            id: chatMessagesTable.id,
            authorAgentId: chatMessagesTable.authorAgentId,
            authorUserId: chatMessagesTable.authorUserId,
        })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, scope.serverId),
                eq(chatMessagesTable.chatId, scope.chatId),
                inArray(chatMessagesTable.id, parentIds)
            )
        );
}

async function readAuthorAgents(
    db: HausDatabase,
    scope: { serverId: string; agents: RoutingAgent[] },
    authors: { authorAgentId: string | null }[]
) {
    const listed = new Set(scope.agents.map((agent) => agent.id));
    const agentIds = [
        ...new Set(
            authors.flatMap((row) =>
                row.authorAgentId && !listed.has(row.authorAgentId) ? [row.authorAgentId] : []
            )
        ),
    ];
    if (agentIds.length === 0) {
        return [];
    }
    return await db
        .select({
            id: agentsTable.id,
            handle: agentsTable.handle,
            name: agentsTable.displayName,
            description: agentsTable.description,
        })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, scope.serverId), inArray(agentsTable.id, agentIds)))
        .orderBy(asc(agentsTable.id));
}

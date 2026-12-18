import { formatIssueCode, type DecisionListOpenInput } from '@haus/api';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { visibleChats } from '../chats/chat-visibility.ts';
import { readMessagesById } from '../chats/read-messages-by-id.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    chatsTable,
    decisionsTable,
    issueWaitsTable,
    issuesTable,
    taskKeysTable,
    tasksTable,
} from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { toDecision } from './decision-shape.ts';

export async function listOpenDecisions(
    db: HausDatabase,
    member: HausUser | null,
    input: DecisionListOpenInput
) {
    await requireServerMembership(db, member, input.serverId);
    if (!member) {
        return [];
    }
    const rows = await db
        .select({
            captainName: agentsTable.displayName,
            chatKind: chatsTable.kind,
            chatName: chatsTable.name,
            decision: decisionsTable,
            issueKey: taskKeysTable.key,
            issueNumber: issuesTable.number,
            taskShortId: tasksTable.shortId,
            taskTitle: tasksTable.title,
        })
        .from(decisionsTable)
        .innerJoin(
            chatsTable,
            and(
                eq(chatsTable.serverId, decisionsTable.serverId),
                eq(chatsTable.id, decisionsTable.chatId)
            )
        )
        .leftJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, chatsTable.serverId),
                eq(agentsTable.id, chatsTable.captainAgentId)
            )
        )
        .leftJoin(
            tasksTable,
            and(eq(tasksTable.serverId, chatsTable.serverId), eq(tasksTable.chatId, chatsTable.id))
        )
        .leftJoin(
            issueWaitsTable,
            and(
                eq(issueWaitsTable.serverId, decisionsTable.serverId),
                eq(issueWaitsTable.decisionId, decisionsTable.id)
            )
        )
        .leftJoin(
            issuesTable,
            and(
                eq(issuesTable.serverId, issueWaitsTable.serverId),
                eq(issuesTable.id, issueWaitsTable.issueId)
            )
        )
        .leftJoin(
            taskKeysTable,
            and(
                eq(taskKeysTable.serverId, issuesTable.serverId),
                eq(taskKeysTable.id, issuesTable.keyId)
            )
        )
        .where(
            and(
                eq(decisionsTable.serverId, input.serverId),
                eq(decisionsTable.addresseeUserId, member.id),
                eq(decisionsTable.status, 'open'),
                isNull(chatsTable.deletedAt),
                visibleChats(member.id)
            )
        )
        .orderBy(asc(decisionsTable.createdAt), asc(decisionsTable.id));
    const messages = await readMessagesById(
        db,
        input.serverId,
        rows.map((row) => row.decision.messageId)
    );
    return rows.map((row) => {
        const message = messages.get(row.decision.messageId);
        if (!message) {
            throw new Error(`Decision ${row.decision.id} has no Message.`);
        }
        return { decision: toDecision(row.decision), message, source: toSource(row) };
    });
}

function toSource(row: {
    captainName: string | null;
    chatKind: 'captain' | 'channel' | 'dm' | 'task';
    chatName: string | null;
    decision: { chatId: string; id: string };
    issueKey: string | null;
    issueNumber: number | null;
    taskShortId: string | null;
    taskTitle: string | null;
}) {
    const { chatId } = row.decision;
    const issueCode =
        row.issueKey && row.issueNumber
            ? formatIssueCode(row.issueKey, row.issueNumber)
            : undefined;
    if (row.chatKind === 'channel' && row.chatName) {
        return {
            chatId,
            kind: 'channel' as const,
            name: row.chatName,
            ...(issueCode ? { issueCode } : {}),
        };
    }
    if (row.chatKind === 'captain' && row.captainName) {
        return {
            chatId,
            kind: 'captain' as const,
            name: row.captainName,
            ...(issueCode ? { issueCode } : {}),
        };
    }
    if (row.chatKind === 'task' && row.taskTitle && row.taskShortId) {
        return {
            chatId,
            kind: 'task' as const,
            name: row.taskTitle,
            taskShortId: row.taskShortId,
            ...(issueCode ? { issueCode } : {}),
        };
    }
    throw new Error(`Decision ${row.decision.id} has no Channel, Captain, or Task source.`);
}

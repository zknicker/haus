import type { DecisionListOpenInput } from '@haus/api';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { visibleChats } from '../chats/chat-visibility.ts';
import { readMessagesById } from '../chats/read-messages-by-id.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatsTable, decisionsTable, tasksTable } from '../postgres/schema.ts';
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
    taskShortId: string | null;
    taskTitle: string | null;
}) {
    const { chatId } = row.decision;
    if (row.chatKind === 'channel' && row.chatName) {
        return { chatId, kind: 'channel' as const, name: row.chatName };
    }
    if (row.chatKind === 'captain' && row.captainName) {
        return { chatId, kind: 'captain' as const, name: row.captainName };
    }
    if (row.chatKind === 'task' && row.taskTitle && row.taskShortId) {
        return { chatId, kind: 'task' as const, name: row.taskTitle, taskShortId: row.taskShortId };
    }
    throw new Error(`Decision ${row.decision.id} has no Channel, Captain, or Task source.`);
}

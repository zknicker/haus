import { and, eq, isNull } from 'drizzle-orm';
import { openAgentChatRead } from '../agent-reads/agent-chat-reads.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentTaskFollowsTable, tasksTable } from '../postgres/schema.ts';

interface TaskMessage {
    chatId: string;
    messageId?: string;
    serverId: string;
}

export async function readOpenTask(
    db: Pick<HausDatabase, 'select'>,
    input: { chatId: string; serverId: string }
) {
    const [task] = await db
        .select({ agentId: tasksTable.agentId, captainId: tasksTable.captainId })
        .from(tasksTable)
        .where(
            and(
                eq(tasksTable.serverId, input.serverId),
                eq(tasksTable.chatId, input.chatId),
                isNull(tasksTable.archivedAt)
            )
        )
        .limit(1);
    return task ?? null;
}

export async function readTaskFollows(
    db: Pick<HausDatabase, 'select'>,
    input: { chatId: string; serverId: string }
) {
    const rows = await db
        .select({
            agentId: agentTaskFollowsTable.agentId,
            followed: agentTaskFollowsTable.followed,
        })
        .from(agentTaskFollowsTable)
        .where(
            and(
                eq(agentTaskFollowsTable.serverId, input.serverId),
                eq(agentTaskFollowsTable.taskChatId, input.chatId)
            )
        );
    return new Map(rows.map((row) => [row.agentId, row.followed]));
}

export async function openMentionedReads(
    db: Pick<HausDatabase, 'execute'>,
    input: TaskMessage,
    captainIds: readonly string[]
) {
    for (const agentId of captainIds) {
        await openAgentChatRead(db, {
            agentId,
            causeMessageId: input.messageId ?? null,
            chatId: input.chatId,
            serverId: input.serverId,
        });
    }
}

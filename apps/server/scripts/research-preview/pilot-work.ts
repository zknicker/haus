import { and, desc, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../../src/postgres/connection.ts';
import {
    chatMessagesTable as messages,
    remindersTable as reminders,
    decisionsTable as decisions,
    tasksTable as tasks,
} from '../../src/postgres/schema.ts';
import type { AgentScope } from '../../src/server-mcp/project-grants.ts';

export async function recentWork(db: HausDatabase, scope: AgentScope, chatId: string) {
    const { agentId, serverId } = scope;
    const chat = await db
        .select({ content: messages.content, at: messages.createdAt, human: messages.authorUserId })
        .from(messages)
        .where(and(eq(messages.serverId, serverId), eq(messages.chatId, chatId)))
        .orderBy(desc(messages.createdAt))
        .limit(12);
    return {
        chat: chat.map((row) => ({
            at: row.at,
            by: row.human ? 'person' : 'captain',
            text: row.content.slice(0, 350),
        })),
        tasks: await db
            .select({ title: tasks.title })
            .from(tasks)
            .where(
                and(
                    eq(tasks.serverId, serverId),
                    eq(tasks.captainId, agentId),
                    isNull(tasks.archivedAt)
                )
            )
            .orderBy(desc(tasks.createdAt))
            .limit(20),
        reminders: await db
            .select({ title: reminders.title, due: reminders.fireAt })
            .from(reminders)
            .where(
                and(
                    eq(reminders.serverId, serverId),
                    eq(reminders.ownerAgentId, agentId),
                    eq(reminders.status, 'scheduled')
                )
            )
            .orderBy(reminders.fireAt)
            .limit(20),
        decisions: await db
            .select({ question: decisions.question, status: decisions.status })
            .from(decisions)
            .where(
                and(
                    eq(decisions.serverId, serverId),
                    eq(decisions.askerAgentId, agentId),
                    eq(decisions.chatId, chatId)
                )
            )
            .orderBy(desc(decisions.createdAt))
            .limit(20),
    };
}

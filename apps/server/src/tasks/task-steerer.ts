import type { TaskActor } from '@haus/api';
import { and, desc, eq, inArray, isNotNull, or } from 'drizzle-orm';
import { actorLabel, decodeIssueAssignment, decodeIssueEvent } from '../issues/issue-inbox.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentInboxTable, chatMessagesTable, tasksTable } from '../postgres/schema.ts';
import { actorFromColumns } from './task-actor.ts';

export interface TaskRun {
    agentId: string;
    runId: string;
    serverId: string;
}

export function taskReporterId(task: {
    captainId: string | null;
    createdByAgentId: string | null;
}) {
    return task.captainId ?? task.createdByAgentId;
}

export async function readTurnSteerer(tx: HausDatabase, run: TaskRun) {
    const [task] = await tx
        .select({
            captainId: tasksTable.captainId,
            chatId: tasksTable.chatId,
            createdByAgentId: tasksTable.createdByAgentId,
        })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, run.serverId), eq(tasksTable.agentId, run.agentId)))
        .limit(1);
    if (!task?.chatId) {
        return null;
    }
    const reporterId = taskReporterId(task);
    if (reporterId && (await tookInputFrom(tx, run, reporterId))) {
        return { agentId: reporterId, kind: 'agent' } satisfies TaskActor;
    }
    const [latest] = await tx
        .select({
            agentId: chatMessagesTable.authorAgentId,
            userId: chatMessagesTable.authorUserId,
        })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, run.serverId),
                eq(chatMessagesTable.chatId, task.chatId),
                or(
                    isNotNull(chatMessagesTable.authorUserId),
                    reporterId ? eq(chatMessagesTable.authorAgentId, reporterId) : undefined
                )
            )
        )
        .orderBy(desc(chatMessagesTable.sequence))
        .limit(1);
    return latest ? actorFromColumns(latest.userId, latest.agentId) : null;
}

async function tookInputFrom(tx: HausDatabase, run: TaskRun, reporterId: string) {
    const ofRun = and(
        eq(agentInboxTable.serverId, run.serverId),
        eq(agentInboxTable.agentId, run.agentId),
        eq(agentInboxTable.runId, run.runId)
    );
    const messages = await tx
        .select({ id: chatMessagesTable.id })
        .from(agentInboxTable)
        .innerJoin(
            chatMessagesTable,
            and(
                eq(chatMessagesTable.serverId, agentInboxTable.serverId),
                eq(chatMessagesTable.id, agentInboxTable.dedupeKey),
                eq(chatMessagesTable.authorAgentId, reporterId)
            )
        )
        .where(ofRun)
        .limit(1);
    if (messages.length > 0) {
        return true;
    }
    const issueItems = await tx
        .select({ content: agentInboxTable.content, source: agentInboxTable.source })
        .from(agentInboxTable)
        .where(and(ofRun, inArray(agentInboxTable.source, ['issue_assignment', 'issue_event'])));
    if (issueItems.length === 0) {
        return false;
    }
    const reporter = await actorLabel(tx, run.serverId, { agentId: reporterId, kind: 'captain' });
    return issueItems.some((item) => issueItemAuthor(item) === reporter);
}

function issueItemAuthor(item: { content: string; source: string }) {
    return item.source === 'issue_assignment'
        ? decodeIssueAssignment(item.content).by
        : decodeIssueEvent(item.content).by;
}

import { type CrewFinish, crewFinishPreviewMaxChars, type TaskActor } from '@haus/api';
import { and, desc, eq, inArray } from 'drizzle-orm';
import { inboxWork } from '../agent-delivery/inbox-work.ts';
import { readIssues } from '../issues/issue-read.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    chatMessagesTable,
    issuesTable,
    issueTaskLinksTable,
    tasksTable,
} from '../postgres/schema.ts';
import { type TaskRun, taskReporterId } from './task-steerer.ts';

export async function settleCrewTurn(
    tx: HausDatabase,
    input: TaskRun & {
        failureReason?: string | undefined;
        status: 'completed' | 'failed' | 'interrupted';
        steerer: TaskActor | null;
    }
) {
    if (input.status === 'interrupted' || input.steerer?.kind === 'user') {
        return null;
    }
    const [task] = await tx
        .select({
            archivedAt: tasksTable.archivedAt,
            captainId: tasksTable.captainId,
            chatId: tasksTable.chatId,
            createdByAgentId: tasksTable.createdByAgentId,
            id: tasksTable.id,
            shortId: tasksTable.shortId,
            title: tasksTable.title,
        })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, input.serverId), eq(tasksTable.agentId, input.agentId)))
        .limit(1);
    const reporterId = task ? taskReporterId(task) : null;
    if (!(task && reporterId) || task.archivedAt) {
        return null;
    }
    const output = task.chatId
        ? await readTurnOutput(tx, {
              agentId: input.agentId,
              chatId: task.chatId,
              runId: input.runId,
              serverId: input.serverId,
          })
        : { latestMessage: undefined, latestMessageTruncated: false, messageCount: 0 };
    if (input.status === 'completed' && output.messageCount === 0) {
        return null;
    }
    const finish: CrewFinish = {
        ending: input.status === 'failed' ? 'failed' : 'finished',
        id: `crew-finish:${task.id}:${input.runId}`,
        issueCodes: await readLinkedIssueCodes(tx, input.serverId, task.id),
        ...(output.latestMessage === undefined
            ? {}
            : {
                  latestMessage: output.latestMessage,
                  latestMessageTruncated: output.latestMessageTruncated,
              }),
        messageCount: output.messageCount,
        ...(input.failureReason ? { reason: input.failureReason } : {}),
        taskShortId: task.shortId,
        title: task.title,
    };
    return await queueCrewFinish(tx, { agentId: reporterId, finish, serverId: input.serverId });
}

export async function queueCrewFinish(
    tx: HausDatabase,
    input: { agentId: string; finish: CrewFinish; serverId: string }
) {
    const { agentId, finish, serverId } = input;
    await inboxWork.enqueue(tx, {
        agentId,
        chatId: null,
        content: JSON.stringify(finish),
        dedupeKey: finish.id,
        mentioned: true,
        serverId,
        source: 'crew_finish',
    });
    return { agentId, serverId };
}

async function readTurnOutput(
    tx: HausDatabase,
    input: { agentId: string; chatId: string; runId: string; serverId: string }
) {
    const rows = await tx
        .select({ content: chatMessagesTable.content })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, input.serverId),
                eq(chatMessagesTable.chatId, input.chatId),
                eq(chatMessagesTable.authorAgentId, input.agentId),
                eq(chatMessagesTable.runId, input.runId)
            )
        )
        .orderBy(desc(chatMessagesTable.sequence));
    const messageCount = rows.length;
    if (messageCount === 0) {
        return { latestMessage: undefined, latestMessageTruncated: false, messageCount: 0 };
    }
    const folded = (rows[0]?.content ?? '').replaceAll(/\s+/gu, ' ').trim();
    if (!folded) {
        return { latestMessage: undefined, latestMessageTruncated: false, messageCount };
    }
    const truncated = folded.length > crewFinishPreviewMaxChars;
    return {
        latestMessage: truncated ? folded.slice(0, crewFinishPreviewMaxChars) : folded,
        latestMessageTruncated: truncated,
        messageCount,
    };
}

export async function readLinkedIssueCodes(tx: HausDatabase, serverId: string, taskId: string) {
    const links = await tx
        .select({ issueId: issueTaskLinksTable.issueId })
        .from(issueTaskLinksTable)
        .where(
            and(eq(issueTaskLinksTable.serverId, serverId), eq(issueTaskLinksTable.taskId, taskId))
        )
        .limit(20);
    if (links.length === 0) {
        return [];
    }
    const issues = await readIssues(
        tx,
        serverId,
        inArray(
            issuesTable.id,
            links.map((link) => link.issueId)
        )
    );
    return issues.map((issue) => issue.code);
}

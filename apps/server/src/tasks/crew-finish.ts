import { type CrewFinish, crewFinishPreviewMaxChars } from '@haus/api';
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

export async function settleCrewTurn(
    tx: HausDatabase,
    input: {
        agentId: string;
        runId: string;
        serverId: string;
        status: 'completed' | 'failed' | 'interrupted';
    }
) {
    if (input.status === 'interrupted') {
        return null;
    }
    const [task] = await tx
        .select({
            starterId: tasksTable.createdByAgentId,
            archivedAt: tasksTable.archivedAt,
            chatId: tasksTable.chatId,
            id: tasksTable.id,
            shortId: tasksTable.shortId,
            title: tasksTable.title,
        })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, input.serverId), eq(tasksTable.agentId, input.agentId)))
        .limit(1);
    if (!task?.starterId || task.archivedAt) {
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
        taskShortId: task.shortId,
        title: task.title,
    };
    await inboxWork.enqueue(tx, {
        agentId: task.starterId,
        chatId: null,
        content: JSON.stringify(finish),
        dedupeKey: finish.id,
        mentioned: true,
        serverId: input.serverId,
        source: 'crew_finish',
    });
    return { agentId: task.starterId, serverId: input.serverId };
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

async function readLinkedIssueCodes(tx: HausDatabase, serverId: string, taskId: string) {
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

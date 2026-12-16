import { crewFinishSchema } from '@haus/api';
import { and, desc, eq, isNotNull, isNull, or } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import type { IssueTx } from '../issues/issue-write.ts';
import {
    agentInboxTable as inbox,
    chatMessagesTable as messages,
    tasksTable as tasks,
} from '../postgres/schema.ts';
import { archiveLockedTask } from './task-archive.ts';
import { completionBlocker, openAssignments } from './task-completion.ts';
import { lockTask } from './task-read.ts';

export async function archiveAnsweredCrew(
    tx: IssueTx,
    delivery: AgentDelivery,
    input: {
        agentId: string;
        serverId: string;
        runId: string;
        chatId: string;
        messageId: string;
    }
) {
    const { agentId, serverId, runId, chatId } = input;
    const [match, other] = await tx
        .select({ id: tasks.id })
        .from(messages)
        .innerJoin(
            tasks,
            and(
                eq(tasks.serverId, messages.serverId),
                eq(tasks.originChatId, messages.chatId),
                eq(tasks.originMessageId, messages.replyToMessageId)
            )
        )
        .where(
            and(
                eq(messages.serverId, serverId),
                eq(messages.chatId, chatId),
                eq(messages.id, input.messageId),
                eq(messages.authorAgentId, agentId),
                eq(messages.completesReply, true),
                eq(tasks.captainId, agentId),
                isNull(tasks.archivedAt)
            )
        )
        .limit(2);
    if (!match || other) {
        return null;
    }
    const task = await lockTask(tx, serverId, match.id);
    if (!task.chatId || !task.agentId || !task.originMessageId) {
        return null;
    }
    const [request] = await tx
        .select({ id: messages.id })
        .from(messages)
        .where(
            and(
                eq(messages.serverId, serverId),
                eq(messages.chatId, chatId),
                eq(messages.id, task.originMessageId),
                isNotNull(messages.authorUserId)
            )
        )
        .limit(1);
    if (!request) {
        return null;
    }
    const [latest] = await tx
        .select({ author: messages.authorAgentId, run: messages.runId })
        .from(messages)
        .where(and(eq(messages.serverId, serverId), eq(messages.chatId, task.chatId)))
        .orderBy(desc(messages.sequence))
        .limit(1);
    if (!latest?.run || latest.author !== task.agentId) {
        return null;
    }
    const key = `crew-finish:${task.id}:${latest.run}`;
    const [notice] = await tx
        .select({ content: inbox.content })
        .from(inbox)
        .where(
            and(
                eq(inbox.serverId, serverId),
                eq(inbox.agentId, agentId),
                eq(inbox.source, 'crew_finish'),
                eq(inbox.dedupeKey, key),
                or(eq(inbox.runId, runId), eq(inbox.noticeRunId, runId))
            )
        )
        .limit(1);
    if (!notice) {
        return null;
    }
    const finish = crewFinishSchema.parse(JSON.parse(notice.content));
    if (
        finish.ending !== 'finished' ||
        finish.taskShortId !== task.shortId ||
        !finish.latestMessage ||
        finish.issueCodes.length ||
        (await openAssignments(tx, task)).length ||
        (await completionBlocker(tx, task))
    ) {
        return null;
    }
    return await archiveLockedTask(tx, { kind: 'agent', agentId }, delivery, task);
}

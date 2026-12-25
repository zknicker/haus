import {
    type TaskActor,
    type TaskTurnSettledEvent,
    taskTurnMessagesMax,
    taskTurnNotificationReason,
} from '@haus/api';
import { and, desc, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable } from '../postgres/schema.ts';
import { taskTurnSettledTopic } from '../realtime/topics.ts';
import { taskForAgent } from './task-descendants.ts';
import type { TaskRun } from './task-steerer.ts';

type TurnReader = Pick<HausDatabase, 'select'>;

interface SettledTask {
    chatId: string | null;
    id: string;
    originMessageId: string | null;
    starterUserId: string | null;
}

export async function prepareTurnFinishedEvent(db: TurnReader, task: SettledTask, run: TaskRun) {
    return await prepareEvent(db, task, run, {
        outcome: 'finished',
        steererUserId: null,
        userId: task.starterUserId,
    });
}

export async function prepareTurnFailedEvent(
    db: TurnReader,
    run: TaskRun,
    steerer: TaskActor | null
) {
    if (steerer?.kind !== 'user') {
        return null;
    }
    const task = await taskForAgent(db, run.serverId, run.agentId);
    if (!task || task.archivedAt) {
        return null;
    }
    return await prepareEvent(db, { ...task, starterUserId: task.createdByUserId }, run, {
        outcome: 'failed',
        steererUserId: steerer.userId,
        userId: steerer.userId,
    });
}

async function prepareEvent(
    db: TurnReader,
    task: SettledTask,
    run: TaskRun,
    turn: Pick<TaskTurnSettledEvent, 'outcome' | 'steererUserId'> & { userId: string | null }
) {
    if (!(task.chatId && turn.userId)) {
        return null;
    }
    const messages = await readTurnMessages(db, task.chatId, run);
    const event: TaskTurnSettledEvent = {
        chatId: task.chatId,
        messageIds: messages.map((message) => message.id),
        originMessageId: task.originMessageId,
        outcome: turn.outcome,
        runId: run.runId,
        sequence: messages[0]?.sequence ?? 0,
        serverId: run.serverId,
        starterUserId: task.starterUserId,
        steererUserId: turn.steererUserId,
        taskId: task.id,
    };
    return taskTurnNotificationReason(event, turn.userId)
        ? taskTurnSettledTopic.prepare(event, { audienceUserId: turn.userId })
        : null;
}

async function readTurnMessages(db: TurnReader, chatId: string, run: TaskRun) {
    return await db
        .select({ id: chatMessagesTable.id, sequence: chatMessagesTable.sequence })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, run.serverId),
                eq(chatMessagesTable.chatId, chatId),
                eq(chatMessagesTable.authorAgentId, run.agentId),
                eq(chatMessagesTable.runId, run.runId)
            )
        )
        .orderBy(desc(chatMessagesTable.sequence))
        .limit(taskTurnMessagesMax);
}

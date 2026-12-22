import {
    type AgentLifecycleEvent,
    type TaskTurnSettledEvent,
    taskTurnMessagesMax,
    taskTurnNotificationReason,
} from '@haus/api';
import { and, desc, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable } from '../postgres/schema.ts';
import { taskTurnSettledTopic } from '../realtime/topics.ts';
import { isNewFailure } from './task-turn-failure.ts';

type SettledTurn = Extract<AgentLifecycleEvent, { phase: 'settled' }>;
type TurnReader = Pick<HausDatabase, 'select'>;

export async function prepareTaskTurnSettledEvent(
    db: TurnReader,
    task: {
        chatId: string | null;
        id: string;
        originMessageId: string | null;
        starterUserId: string | null;
    },
    turn: SettledTurn
) {
    const outcome = turnOutcomes[turn.outcome];
    if (!(outcome && task.chatId && task.starterUserId)) {
        return null;
    }
    const messages = await readTurnMessages(db, task.chatId, turn);
    const event: TaskTurnSettledEvent = {
        chatId: task.chatId,
        messageIds: messages.map((message) => message.id),
        originMessageId: task.originMessageId,
        outcome,
        runId: turn.runId,
        sequence: messages[0]?.sequence ?? 0,
        serverId: turn.serverId,
        starterUserId: task.starterUserId,
        taskId: task.id,
    };
    if (!taskTurnNotificationReason(event, task.starterUserId)) {
        return null;
    }
    if (outcome === 'failed' && !(await isNewFailure(db, turn))) {
        return null;
    }
    return taskTurnSettledTopic.prepare(event, { audienceUserId: task.starterUserId });
}

const turnOutcomes: Record<SettledTurn['outcome'], TaskTurnSettledEvent['outcome'] | null> = {
    completed: 'finished',
    failed: 'failed',
    interrupted: null,
    stopped: null,
};

async function readTurnMessages(db: TurnReader, chatId: string, turn: SettledTurn) {
    return await db
        .select({ id: chatMessagesTable.id, sequence: chatMessagesTable.sequence })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, turn.serverId),
                eq(chatMessagesTable.chatId, chatId),
                eq(chatMessagesTable.authorAgentId, turn.agentId),
                eq(chatMessagesTable.runId, turn.runId)
            )
        )
        .orderBy(desc(chatMessagesTable.sequence))
        .limit(taskTurnMessagesMax);
}

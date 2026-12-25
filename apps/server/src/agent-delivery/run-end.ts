import { and, desc, eq } from 'drizzle-orm';
import { prepareMessageCreatedEvent } from '../chats/message-created-event.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable } from '../postgres/schema.ts';
import { taskForAgent } from '../tasks/task-descendants.ts';
import type { TaskRun } from '../tasks/task-steerer.ts';
import * as store from './store.ts';

type LastText = Awaited<ReturnType<typeof countLastText>>;

interface RunAgent {
    agentId: string;
    serverId: string;
}

export async function endRunRecord(tx: HausDatabase, agent: RunAgent) {
    const lastText = await countLastText(tx, agent);
    await store.clearActiveRun(tx, agent.agentId);
    return lastText;
}

export async function isActiveRun(tx: HausDatabase, run: TaskRun) {
    const state = await store.readDeliveryState(tx, run.agentId);
    return state?.activeRunId === run.runId;
}

export async function prepareLastTextEvents(
    tx: HausDatabase,
    lastText: LastText,
    toldUserIds: readonly string[] = []
) {
    if (!lastText) {
        return [];
    }
    const notifiedUserIds = [...new Set([...lastText.mentionedUserIds, ...toldUserIds])];
    return [await prepareMessageCreatedEvent(tx, lastText, null, notifiedUserIds)];
}

export async function countLastText(tx: HausDatabase, { agentId, serverId }: RunAgent) {
    const task = await taskForAgent(tx, serverId, agentId);
    if (!task?.chatId) {
        return null;
    }
    const [newest] = await tx
        .select({ id: chatMessagesTable.id, progress: chatMessagesTable.progress })
        .from(chatMessagesTable)
        .where(
            and(
                eq(chatMessagesTable.serverId, serverId),
                eq(chatMessagesTable.chatId, task.chatId),
                eq(chatMessagesTable.authorAgentId, agentId)
            )
        )
        .orderBy(desc(chatMessagesTable.sequence))
        .limit(1);
    if (!newest?.progress) {
        return null;
    }
    const [counted] = await tx
        .update(chatMessagesTable)
        .set({ progress: false })
        .where(and(eq(chatMessagesTable.serverId, serverId), eq(chatMessagesTable.id, newest.id)))
        .returning();
    return counted && !task.archivedAt ? counted : null;
}

import { and, eq, isNotNull } from 'drizzle-orm';
import { setStopped } from '../agent-delivery/store.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { tasksTable } from '../postgres/schema.ts';
import { restoreLockedTask } from './task-archive.ts';
import { lockTask } from './task-read.ts';

type Tx = Parameters<Parameters<HausDatabase['transaction']>[0]>[0];

export async function restoreTaskForMessage(tx: Tx, input: { chatId: string; serverId: string }) {
    const [task] = await tx
        .select({
            agentId: tasksTable.agentId,
            archivedAt: tasksTable.archivedAt,
            id: tasksTable.id,
        })
        .from(tasksTable)
        .where(
            and(
                eq(tasksTable.serverId, input.serverId),
                eq(tasksTable.chatId, input.chatId),
                isNotNull(tasksTable.agentId)
            )
        )
        .limit(1);
    if (!task?.agentId) {
        return { events: [], sessions: [] };
    }
    if (task.archivedAt === null) {
        await setStopped(tx, { agentId: task.agentId, serverId: input.serverId, stopped: false });
        return { events: [], sessions: [] };
    }
    const restored = await restoreLockedTask(tx, await lockTask(tx, input.serverId, task.id));
    return { events: restored.events, sessions: restored.sessions ?? [] };
}

import { and, eq, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { tasksTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { requireTaskActor } from './task-actor.ts';
import { requireTaskAgentAccess } from './task-descendants.ts';
import { requireTaskPlace, TaskRefusalError } from './task-errors.ts';
import { prepareTaskUpdatedEvent } from './task-events.ts';
import { lockTask, readTask } from './task-read.ts';
import type { TaskWriteResult } from './task-write-result.ts';

export async function renameTaskAsAgent(
    db: HausDatabase,
    input: { agentId: string; replace: boolean; serverId: string; taskId: string; title: string }
) {
    const actor = { agentId: input.agentId, kind: 'agent' } as const;
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await requireTaskActor(tx, input.serverId, actor);
        const current = await lockTask(tx, input.serverId, input.taskId);
        requireTaskPlace(current);
        await requireTaskAgentAccess(tx, actor, current, 'rename');
        if (current.titleCustom && !input.replace && current.title !== input.title) {
            throw new TaskRefusalError(
                'TASK_NAME_CHOSEN',
                `Someone named this Task “${current.title}”, so it keeps that name. If a person asked for a new one, run it again with --replace.`
            );
        }
        await tx
            .update(tasksTable)
            .set({
                title: input.title,
                titleCustom: current.titleCustom || current.agentId !== input.agentId,
                updatedAt: sql`now()`,
            })
            .where(and(eq(tasksTable.serverId, input.serverId), eq(tasksTable.id, current.id)));
        const task = await readTask(tx, input.serverId, current.id);
        return {
            events: [prepareTaskUpdatedEvent(task)],
            task,
            wakes: [],
        } satisfies TaskWriteResult;
    });
}

import type { TaskRetryCheckoutInput } from '@haus/api';
import { and, eq, sql } from 'drizzle-orm';
import { readDeliveryState } from '../agent-delivery/store.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { tasksTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { requireTaskActor, type TaskActor } from './task-actor.ts';
import { requireTaskPlace, TaskInvariantError } from './task-errors.ts';
import { prepareTaskUpdatedEvent } from './task-events.ts';
import { lockTask, readTask } from './task-read.ts';
import type { TaskWriteResult } from './task-write-result.ts';

export async function retryTaskCheckout(
    db: HausDatabase,
    actor: TaskActor,
    input: TaskRetryCheckoutInput
) {
    return await db.transaction(async (tx) => {
        const { serverId, taskId } = input;
        await lockServerRow(tx, serverId);
        await requireTaskActor(tx, serverId, actor);
        const current = await lockTask(tx, serverId, taskId);
        requireTaskPlace(current);
        const { agentId } = current;
        const delivery = agentId ? await readDeliveryState(tx, agentId) : null;
        if (
            !agentId ||
            current.archivedAt ||
            delivery?.lastFailureKind !== 'checkout' ||
            delivery.activeRunId
        ) {
            throw new TaskInvariantError('This Task is no longer waiting for its repo.');
        }
        if (input.withoutRepo) {
            await tx
                .update(tasksTable)
                .set({
                    repo: null,
                    repoRef: null,
                    updatedAt: sql`now()`,
                    version: sql`${tasksTable.version} + 1`,
                })
                .where(and(eq(tasksTable.serverId, serverId), eq(tasksTable.id, taskId)));
        }
        const task = await readTask(tx, serverId, taskId);
        const result: TaskWriteResult = {
            events: input.withoutRepo ? [prepareTaskUpdatedEvent(task)] : [],
            task,
            wakes: [],
        };
        return { agentId, result };
    });
}

import { and, asc, count, eq, inArray, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, tasksTable } from '../postgres/schema.ts';
import type { TaskActor } from './task-actor.ts';
import { TaskInvariantError } from './task-errors.ts';

type Reader = Pick<HausDatabase, 'select'>;

const maxTaskChildDepth = 2;
const maxUnarchivedTaskChildren = 4;

export async function readTaskDescendants(
    db: Reader,
    parent: { agentId: string | null; serverId: string }
) {
    const descendants: { id: string; agentId: string | null }[] = [];
    let ids = parent.agentId ? [parent.agentId] : [];
    for (let depth = 0; ids.length && depth < maxTaskChildDepth; depth += 1) {
        const children = await db
            .select({ id: tasksTable.id, agentId: tasksTable.agentId })
            .from(tasksTable)
            .where(
                and(
                    eq(tasksTable.serverId, parent.serverId),
                    inArray(tasksTable.createdByAgentId, ids),
                    isNull(tasksTable.captainId),
                    isNull(tasksTable.archivedAt)
                )
            )
            .orderBy(asc(tasksTable.id));
        descendants.push(...children);
        ids = children.flatMap((child) => (child.agentId ? [child.agentId] : []));
    }
    return descendants;
}

export async function readTaskParent(
    db: Reader,
    task: {
        captainId: string | null;
        createdByAgentId: string | null;
        serverId: string;
    }
) {
    if (task.captainId !== null || task.createdByAgentId === null) {
        return null;
    }

    return await taskForAgent(db, task.serverId, task.createdByAgentId);
}

export async function taskForAgent(db: Reader, serverId: string, agentId: string) {
    const [task] = await db
        .select()
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, serverId), eq(tasksTable.agentId, agentId)))
        .limit(1);
    return task;
}

export async function requireTaskAncestorsActive(
    db: Reader,
    task: {
        captainId: string | null;
        createdByAgentId: string | null;
        serverId: string;
    }
) {
    const parent = await readTaskParent(db, task);
    let ancestor = parent;
    for (let depth = 0; ancestor && depth < maxTaskChildDepth; depth += 1) {
        if (ancestor.archivedAt !== null) {
            throw new TaskInvariantError(
                'This Task’s parent is archived, so restore the parent first.'
            );
        }
        ancestor = await readTaskParent(db, ancestor);
    }
    return parent;
}

export async function requireTaskAgentAccess(
    db: Reader,
    actor: TaskActor,
    task: {
        agentId: string | null;
        captainId: string | null;
        createdByAgentId: string | null;
        serverId: string;
    },
    change: 'archive or restore' | 'rename'
) {
    if (actor.kind !== 'agent' || task.agentId === actor.agentId) {
        return;
    }

    const [agent] = await db
        .select({ kind: agentsTable.kind })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, task.serverId), eq(agentsTable.id, actor.agentId)))
        .limit(1);
    if (agent?.kind !== 'task') {
        return;
    }

    if (task.createdByAgentId === actor.agentId) {
        return;
    }

    throw new TaskInvariantError(
        `A Task agent may ${change} only its own Task or a direct child Task.`
    );
}

export async function requireTaskChildCapacity(
    db: Reader,
    input: { parentAgentId: string; serverId: string }
) {
    const [row] = await db
        .select({ count: count(tasksTable.id) })
        .from(tasksTable)
        .where(
            and(
                eq(tasksTable.serverId, input.serverId),
                eq(tasksTable.createdByAgentId, input.parentAgentId),
                isNull(tasksTable.captainId),
                isNull(tasksTable.archivedAt)
            )
        );
    if (Number(row?.count ?? 0) >= maxUnarchivedTaskChildren) {
        throw new TaskInvariantError(
            `A Task can have at most ${maxUnarchivedTaskChildren} active child Tasks.`
        );
    }
}

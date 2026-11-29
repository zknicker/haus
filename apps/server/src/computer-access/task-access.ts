import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable, tasksTable } from '../postgres/schema.ts';

type Reader = Pick<HausDatabase, 'select'>;

export interface TaskSession {
    archived: boolean;
    computerId: string;
}

export async function readTaskSession(db: Reader, input: { agentId: string; serverId: string }) {
    const [task] = await db
        .select({ archivedAt: tasksTable.archivedAt, computerId: tasksTable.computerId })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, input.serverId), eq(tasksTable.agentId, input.agentId)))
        .limit(1);
    if (!task?.computerId) {
        return null;
    }
    const session: TaskSession = {
        archived: task.archivedAt !== null,
        computerId: task.computerId,
    };
    return session;
}

export async function personMayStartTaskOn(
    db: Reader,
    input: { computerId: string; serverId: string; userId: string }
) {
    const [computer] = await db
        .select({
            attachedByUserId: computersTable.attachedByUserId,
            scope: computersTable.agentAccessScope,
        })
        .from(computersTable)
        .where(
            and(
                eq(computersTable.serverId, input.serverId),
                eq(computersTable.id, input.computerId)
            )
        )
        .limit(1);
    return Boolean(
        computer && (computer.scope === 'shared' || computer.attachedByUserId === input.userId)
    );
}

import { and, eq, inArray, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { issuesTable, tasksTable } from '../postgres/schema.ts';

export async function creditTaskStartersWithIssues(
    tx: Pick<HausDatabase, 'update'>,
    input: { serverId: string; taskIds: string[] }
) {
    await tx
        .update(issuesTable)
        .set({
            creatorAgentId: sql`${tasksTable.createdByAgentId}`,
            creatorTaskId: null,
            creatorUserId: sql`${tasksTable.createdByUserId}`,
        })
        .from(tasksTable)
        .where(
            and(
                eq(issuesTable.serverId, input.serverId),
                inArray(issuesTable.creatorTaskId, input.taskIds),
                eq(tasksTable.serverId, issuesTable.serverId),
                eq(tasksTable.id, issuesTable.creatorTaskId)
            )
        );
}

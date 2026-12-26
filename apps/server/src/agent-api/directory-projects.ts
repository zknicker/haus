import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { projectsTable, taskKeysTable } from '../postgres/schema.ts';

export async function listDirectoryProjects(
    db: Pick<HausDatabase, 'select'>,
    runner: ResolvedRunner
) {
    return await db
        .select({
            archived: sql<boolean>`${projectsTable.archivedAt} is not null`,
            captains: sql<string[]>`coalesce((
                select array_agg(agent.handle order by agent.handle) from agents agent
                where agent.server_id = ${projectsTable.serverId}
                    and agent.home_project_id = ${projectsTable.id}
                    and agent.kind = 'captain'
                    and agent.retired_at is null
            ), '{}')`,
            description: projectsTable.description,
            home: sql<boolean>`exists (
                select 1 from agents agent
                where agent.server_id = ${projectsTable.serverId}
                    and agent.id = ${runner.agentId}
                    and agent.home_project_id = ${projectsTable.id}
            )`,
            key: taskKeysTable.key,
            name: projectsTable.name,
        })
        .from(projectsTable)
        .innerJoin(
            taskKeysTable,
            and(
                eq(taskKeysTable.serverId, projectsTable.serverId),
                eq(taskKeysTable.id, projectsTable.taskKeyId)
            )
        )
        .where(and(eq(projectsTable.serverId, runner.serverId), isNull(projectsTable.deletedAt)))
        .orderBy(sql`${projectsTable.archivedAt} is not null`, asc(projectsTable.name));
}

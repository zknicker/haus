import type { Project } from '@haus/api';
import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { computerNameSql } from '../computers/computer-name.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable, projectsTable, taskKeysTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { ProjectNotFoundError } from './project-errors.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function listProjects(
    db: Reader,
    member: Pick<HausUser, 'id'> | null,
    serverId: string
) {
    await requireServerMembership(db, member, serverId);
    return await readProjects(db, serverId);
}

export async function requireProject(db: Reader, input: { projectId: string; serverId: string }) {
    const [project] = await readProjects(db, input.serverId, input.projectId);
    if (!project) {
        throw new ProjectNotFoundError();
    }
    return project;
}

async function readProjects(db: Reader, serverId: string, projectId?: string) {
    const rows = await db
        .select({
            archivedAt: projectsTable.archivedAt,
            color: sql<Project['color']>`${projectsTable.color}`,
            defaultComputerId: projectsTable.defaultTaskComputerId,
            defaultComputerName: computerNameSql,
            description: projectsTable.description,
            homeAgentIds: sql<string[]>`coalesce((
                select array_agg(agent.id order by agent.created_at, agent.id) from agents agent
                where agent.server_id = ${projectsTable.serverId}
                    and agent.home_project_id = ${projectsTable.id}
                    and agent.retired_at is null
            ), '{}')`,
            icon: projectsTable.icon,
            id: projectsTable.id,
            key: taskKeysTable.key,
            keyEditable: sql<boolean>`${taskKeysTable.nextNumber} = 1`,
            name: projectsTable.name,
            serverId: projectsTable.serverId,
            taskKeyId: projectsTable.taskKeyId,
        })
        .from(projectsTable)
        .innerJoin(
            taskKeysTable,
            and(
                eq(taskKeysTable.serverId, projectsTable.serverId),
                eq(taskKeysTable.id, projectsTable.taskKeyId)
            )
        )
        .leftJoin(
            computersTable,
            and(
                eq(computersTable.serverId, projectsTable.serverId),
                eq(computersTable.id, projectsTable.defaultTaskComputerId)
            )
        )
        .where(
            and(
                eq(projectsTable.serverId, serverId),
                isNull(projectsTable.deletedAt),
                projectId === undefined ? undefined : eq(projectsTable.id, projectId)
            )
        )
        .orderBy(asc(projectsTable.name));
    return rows.map(
        ({ defaultComputerId, defaultComputerName, ...row }) =>
            ({
                ...row,
                archivedAt: row.archivedAt?.toISOString() ?? null,
                defaultMachine:
                    defaultComputerId === null
                        ? null
                        : { computerId: defaultComputerId, computerName: defaultComputerName },
            }) satisfies Project
    );
}

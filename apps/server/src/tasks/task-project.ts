import { and, asc, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, projectsTable, taskKeysTable } from '../postgres/schema.ts';
import { ProjectNotFoundError } from '../projects/project-errors.ts';
import { TaskInvariantError, TaskProjectNotHomeError } from './task-errors.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function notHomeProjectError(
    db: Reader,
    input: { projectId: string; serverId: string }
) {
    const project = await readProject(db, input);
    return new TaskProjectNotHomeError({
        key: project.key,
        name: project.name,
        homeAgentHandles: await readHomeAgentHandles(db, input),
    });
}

async function readProject(db: Reader, input: { projectId: string; serverId: string }) {
    const [project] = await db
        .select({ key: taskKeysTable.key, name: projectsTable.name })
        .from(projectsTable)
        .innerJoin(
            taskKeysTable,
            and(
                eq(taskKeysTable.serverId, projectsTable.serverId),
                eq(taskKeysTable.id, projectsTable.taskKeyId)
            )
        )
        .where(
            and(
                eq(projectsTable.serverId, input.serverId),
                eq(projectsTable.id, input.projectId),
                isNull(projectsTable.deletedAt)
            )
        )
        .limit(1);
    if (!project) {
        throw new ProjectNotFoundError();
    }
    return project;
}

export async function readProjectByKey(db: Reader, input: { key: string; serverId: string }) {
    const [project] = await db
        .select({ projectId: projectsTable.id })
        .from(projectsTable)
        .innerJoin(
            taskKeysTable,
            and(
                eq(taskKeysTable.serverId, projectsTable.serverId),
                eq(taskKeysTable.id, projectsTable.taskKeyId)
            )
        )
        .where(
            and(
                eq(projectsTable.serverId, input.serverId),
                eq(taskKeysTable.key, input.key),
                isNull(projectsTable.deletedAt)
            )
        )
        .limit(1);
    if (!project) {
        throw new TaskInvariantError(`No Project has the key ${input.key}.`);
    }
    return project;
}

async function readHomeAgentHandles(db: Reader, input: { projectId: string; serverId: string }) {
    const agents = await db
        .select({ handle: agentsTable.handle })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, input.serverId),
                eq(agentsTable.homeProjectId, input.projectId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        )
        .orderBy(asc(agentsTable.createdAt), asc(agentsTable.id));
    return agents.map(({ handle }) => handle);
}

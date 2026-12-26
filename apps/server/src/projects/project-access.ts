import { and, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { projectsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { ProjectArchivedError, ProjectNotFoundError } from './project-errors.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function requireProjectWriteAccess(
    db: Reader,
    member: Pick<HausUser, 'id'> | null,
    input: { projectId: string; serverId: string }
) {
    await requireServerMembership(db, member, input.serverId);
    await requireOpenProject(db, input);
}

export async function requireOpenProject(
    db: Reader,
    input: { projectId: string; serverId: string }
) {
    const [project] = await db
        .select({ archivedAt: projectsTable.archivedAt })
        .from(projectsTable)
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
    if (project.archivedAt) {
        throw new ProjectArchivedError();
    }
}

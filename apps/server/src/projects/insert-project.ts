import type { HausDatabase } from '../postgres/connection.ts';
import { violatesConstraint } from '../postgres/constraint-violation.ts';
import { projectsTable } from '../postgres/schema.ts';
import { ProjectNameTakenError } from './project-errors.ts';
import { claimProjectKey } from './project-key.ts';

export type NewProject = Omit<typeof projectsTable.$inferInsert, 'taskKeyId'> & { key?: string };

export async function insertProject(tx: HausDatabase, { key, ...project }: NewProject) {
    const claimed = await claimProjectKey(tx, {
        key,
        name: project.name,
        serverId: project.serverId,
    });
    try {
        await tx.insert(projectsTable).values({ ...project, taskKeyId: claimed.taskKeyId });
    } catch (error) {
        if (violatesConstraint(error, 'projects_server_name_key')) {
            throw new ProjectNameTakenError();
        }
        throw error;
    }
    return claimed;
}

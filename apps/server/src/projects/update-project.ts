import type { ProjectUpdateInput } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { renameProjectFolder } from '../drive/project-folder.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { violatesConstraint } from '../postgres/constraint-violation.ts';
import { projectsTable } from '../postgres/schema.ts';
import { artifactUpdatedTopic, projectUpdatedTopic } from '../realtime/topics.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { HausUser } from '../users/haus-user.ts';
import { requireProjectWriteAccess } from './project-access.ts';
import { ProjectNameTakenError } from './project-errors.ts';
import { renameProjectKey } from './project-key.ts';
import { requireProject } from './project-read.ts';

const editableFields = ['color', 'description', 'icon', 'name'] as const;

export async function updateProject(
    db: HausDatabase,
    member: HausUser | null,
    input: ProjectUpdateInput
) {
    const { projectId, serverId } = input;
    const changed = await db.transaction(async (tx) => {
        await lockServerRow(tx, serverId);
        await requireProjectWriteAccess(tx, member, input);
        const current = await requireProject(tx, input);
        const edits = Object.fromEntries(
            editableFields.flatMap((field) =>
                input[field] === undefined || input[field] === current[field]
                    ? []
                    : [[field, input[field]]]
            )
        );
        const edited = Object.keys(edits).length > 0;
        if (edited) {
            await updateProjectRow(tx, input, edits);
        }
        const key = input.key === undefined || input.key === current.key ? null : input.key;
        if (key === null) {
            return { movedFiles: 0, project: edited };
        }
        await renameProjectKey(tx, { key, serverId, taskKeyId: current.taskKeyId });
        const movedFiles = await renameProjectFolder(tx, {
            fromKey: current.key,
            projectId,
            serverId,
            toKey: key,
        });
        return { movedFiles, project: true };
    });
    return {
        events: [
            ...(changed.project ? [projectUpdatedTopic.prepare({ projectId, serverId })] : []),
            ...(changed.movedFiles > 0
                ? [artifactUpdatedTopic.prepare({ artifactId: null, serverId })]
                : []),
        ],
        project: await requireProject(db, input),
    };
}

async function updateProjectRow(
    tx: Pick<HausDatabase, 'update'>,
    input: { projectId: string; serverId: string },
    edits: Partial<typeof projectsTable.$inferInsert>
) {
    try {
        await tx
            .update(projectsTable)
            .set(edits)
            .where(
                and(
                    eq(projectsTable.serverId, input.serverId),
                    eq(projectsTable.id, input.projectId)
                )
            );
    } catch (error) {
        if (violatesConstraint(error, 'projects_server_name_key')) {
            throw new ProjectNameTakenError();
        }
        throw error;
    }
}

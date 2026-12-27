import type { ProjectCreateInput } from '@haus/api';
import type { HausDatabase } from '../postgres/connection.ts';
import { createOpaqueId } from '../postgres/opaque-id.ts';
import { artifactUpdatedTopic, projectUpdatedTopic } from '../realtime/topics.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { HausUser } from '../users/haus-user.ts';
import { insertProject } from './insert-project.ts';
import { requireProject } from './project-read.ts';

export async function createProject(
    db: HausDatabase,
    member: HausUser | null,
    input: ProjectCreateInput
) {
    const { serverId } = input;
    const projectId = createOpaqueId('prj');
    const { movedFiles } = await db.transaction(async (tx) => {
        await lockServerRow(tx, serverId);
        await requireServerMembership(tx, member, serverId);
        return await insertProject(tx, {
            color: input.color ?? null,
            description: input.description ?? null,
            icon: input.icon ?? null,
            id: projectId,
            key: input.key,
            name: input.name,
            serverId,
        });
    });
    return {
        events: [
            ...(movedFiles ? [artifactUpdatedTopic.prepare({ artifactId: null, serverId })] : []),
            projectUpdatedTopic.prepare({ projectId, serverId }),
        ],
        project: await requireProject(db, { projectId, serverId }),
    };
}

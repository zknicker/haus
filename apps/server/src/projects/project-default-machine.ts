import type { ProjectSetDefaultMachineInput } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { computersTable, projectsTable } from '../postgres/schema.ts';
import { projectUpdatedTopic } from '../realtime/topics.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { HausUser } from '../users/haus-user.ts';
import { requireProjectWriteAccess } from './project-access.ts';
import { ProjectNotFoundError } from './project-errors.ts';

export async function clearComputerDefaults(
    tx: HausDatabase,
    serverId: string,
    computerId: string
) {
    const cleared = await tx
        .update(projectsTable)
        .set({ defaultTaskComputerId: null })
        .where(
            and(
                eq(projectsTable.serverId, serverId),
                eq(projectsTable.defaultTaskComputerId, computerId)
            )
        )
        .returning({ projectId: projectsTable.id });
    return cleared.map(({ projectId }) => projectId);
}

export async function setProjectDefaultMachine(
    db: HausDatabase,
    member: HausUser | null,
    input: ProjectSetDefaultMachineInput
) {
    const { computerId } = input;
    await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        await requireProjectWriteAccess(tx, member, input);
        if (computerId !== null) {
            const [computer] = await tx
                .select({ id: computersTable.id })
                .from(computersTable)
                .where(
                    and(
                        eq(computersTable.serverId, input.serverId),
                        eq(computersTable.id, computerId)
                    )
                )
                .limit(1);
            if (!computer) {
                throw new ProjectNotFoundError('That Machine is not attached to this Server.');
            }
        }
        await tx
            .update(projectsTable)
            .set({ defaultTaskComputerId: computerId })
            .where(
                and(
                    eq(projectsTable.serverId, input.serverId),
                    eq(projectsTable.id, input.projectId)
                )
            );
    });
    projectUpdatedTopic.announce({ projectId: input.projectId, serverId: input.serverId });
    return { computerId };
}

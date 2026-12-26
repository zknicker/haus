import { and, eq, inArray, isNotNull } from 'drizzle-orm';
import type { AttachmentRoot } from '../attachments/attachment-root.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, attachmentsTable, chatsTable, projectsTable } from '../postgres/schema.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { removeAnchoredWork } from '../reminders/remove-anchored-work.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { deleteProjectTasks } from '../tasks/task-chat-removal.ts';
import { listProjectTaskChatIds } from '../tasks/task-chat.ts';

type Tx = Parameters<Parameters<HausDatabase['transaction']>[0]>[0];

interface ProjectTarget {
    projectId: string;
    serverId: string;
}

export async function purgeDeletedProjects(db: HausDatabase, root: AttachmentRoot) {
    const projects = await db
        .select({ projectId: projectsTable.id, serverId: projectsTable.serverId })
        .from(projectsTable)
        .where(isNotNull(projectsTable.deletedAt));
    for (const project of projects) {
        await purgeDeletedProject(db, root, project);
    }
}

export async function purgeDeletedProject(
    db: HausDatabase,
    root: AttachmentRoot,
    input: ProjectTarget
) {
    const taskChatIds = await listProjectTaskChatIds(db, {
        projectIds: [input.projectId],
        serverId: input.serverId,
    });
    await root.discardAttachments(
        input.serverId,
        async () =>
            await db
                .select({
                    attachmentId: attachmentsTable.id,
                    stagingKey: attachmentsTable.stagingKey,
                })
                .from(attachmentsTable)
                .where(
                    and(
                        eq(attachmentsTable.serverId, input.serverId),
                        inArray(attachmentsTable.chatId, taskChatIds)
                    )
                )
    );
    const events = await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const [deleted] = await tx
            .select({ id: projectsTable.id })
            .from(projectsTable)
            .where(
                and(
                    eq(projectsTable.serverId, input.serverId),
                    eq(projectsTable.id, input.projectId),
                    isNotNull(projectsTable.deletedAt)
                )
            );
        if (!deleted) {
            return [];
        }
        await tx
            .update(agentsTable)
            .set({ homeProjectId: null })
            .where(
                and(
                    eq(agentsTable.serverId, input.serverId),
                    eq(agentsTable.homeProjectId, input.projectId)
                )
            );
        return await removeProjects(tx, {
            projectIds: [input.projectId],
            serverId: input.serverId,
        });
    });
    publishRealtime(events);
}

export async function removeProjects(
    tx: Tx,
    input: { projectIds: readonly string[]; serverId: string }
) {
    const { serverId } = input;
    const projectIds = [...input.projectIds];
    const chatIds = await listProjectTaskChatIds(tx, { projectIds, serverId });
    const events = await removeAnchoredWork(tx, { chatIds, serverId });
    const tasks = await deleteProjectTasks(tx, { projectIds, serverId });
    await tx
        .delete(chatsTable)
        .where(and(eq(chatsTable.serverId, serverId), inArray(chatsTable.id, chatIds)));
    await tx
        .delete(projectsTable)
        .where(and(eq(projectsTable.serverId, serverId), inArray(projectsTable.id, projectIds)));
    return [...events, ...tasks.events];
}

import { and, eq, inArray } from 'drizzle-orm';
import { requireMessageAttachments } from '../attachments/message-attachments.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { attachmentsTable } from '../postgres/schema.ts';
import type { HausUser } from '../users/haus-user.ts';

export async function requireStartAttachments(
    tx: Pick<HausDatabase, 'select'>,
    member: HausUser | null,
    input: { attachmentIds?: string[] | undefined; projectId: string; serverId: string }
) {
    if (!(member && input.attachmentIds)) {
        return [];
    }
    return await requireMessageAttachments(tx, member, {
        attachmentIds: input.attachmentIds,
        chatId: input.projectId,
        serverId: input.serverId,
    });
}

export async function moveStartAttachments(
    tx: Pick<HausDatabase, 'update'>,
    input: { attachmentIds: string[]; chatId: string; serverId: string }
) {
    if (input.attachmentIds.length === 0) {
        return;
    }
    await tx
        .update(attachmentsTable)
        .set({ chatId: input.chatId, updatedAt: new Date() })
        .where(
            and(
                eq(attachmentsTable.serverId, input.serverId),
                inArray(attachmentsTable.id, input.attachmentIds)
            )
        );
}

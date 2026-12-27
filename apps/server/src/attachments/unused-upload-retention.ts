import { and, eq, isNotNull, isNull, lt } from 'drizzle-orm';
import { type SweepTimers, startBootSweep } from '../boot-sweep.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { attachmentsTable } from '../postgres/schema.ts';
import type { AttachmentRoot } from './attachment-root.ts';

const sweepIntervalMs = 60 * 60 * 1000;
const retentionMs = 7 * 24 * 60 * 60 * 1000;

export async function deleteUnusedUploads(db: HausDatabase, root: AttachmentRoot, now: Date) {
    const unused = and(
        isNull(attachmentsTable.chatId),
        isNotNull(attachmentsTable.uploaderUserId),
        lt(attachmentsTable.updatedAt, new Date(now.getTime() - retentionMs))
    );
    const servers = await db
        .selectDistinct({ serverId: attachmentsTable.serverId })
        .from(attachmentsTable)
        .where(unused);
    for (const { serverId } of servers) {
        await root.discardAttachments(
            serverId,
            async () =>
                await db
                    .delete(attachmentsTable)
                    .where(and(eq(attachmentsTable.serverId, serverId), unused))
                    .returning({
                        attachmentId: attachmentsTable.id,
                        stagingKey: attachmentsTable.stagingKey,
                    })
        );
    }
}

export function startUnusedUploadRetentionSweep(
    db: HausDatabase,
    root: AttachmentRoot,
    clock: { now(): Date },
    timers?: SweepTimers
) {
    return startBootSweep({
        intervalMs: sweepIntervalMs,
        name: 'unused upload retention sweep',
        run: () => deleteUnusedUploads(db, root, clock.now()),
        timers,
    });
}

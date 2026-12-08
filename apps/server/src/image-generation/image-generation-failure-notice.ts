import { formatImageGenerationLink } from '@haus/api';
import { and, asc, eq, isNotNull, isNull, or } from 'drizzle-orm';
import { enqueueInboxItem, ensureDeliveryState } from '../agent-delivery/store.ts';
import { linkParentChatsTable } from '../chats/link-visibility.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable, imageGenerationLinksTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { ImageGenerationRow } from './image-generation-shape.ts';

export const imageGenerationFailedInboxSource = 'image_generation_failed';

export interface ImageGenerationFailureWake {
    agentId: string;
    serverId: string;
}

export async function enqueueImageGenerationFailureNotice(
    db: HausDatabase,
    row: Pick<
        ImageGenerationRow,
        'agentId' | 'failureReason' | 'id' | 'modelDisplayName' | 'serverId'
    >
): Promise<ImageGenerationFailureWake | null> {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, row.serverId);
        const [link] = await tx
            .select({ chatId: imageGenerationLinksTable.chatId })
            .from(imageGenerationLinksTable)
            .innerJoin(
                chatsTable,
                and(
                    eq(chatsTable.serverId, imageGenerationLinksTable.serverId),
                    eq(chatsTable.id, imageGenerationLinksTable.chatId)
                )
            )
            .leftJoin(
                linkParentChatsTable,
                and(
                    eq(linkParentChatsTable.serverId, chatsTable.serverId),
                    eq(linkParentChatsTable.id, chatsTable.parentChatId)
                )
            )
            .where(
                and(
                    eq(imageGenerationLinksTable.serverId, row.serverId),
                    eq(imageGenerationLinksTable.generationId, row.id),
                    isNull(chatsTable.deletedAt),
                    or(
                        isNull(chatsTable.parentChatId),
                        and(
                            isNotNull(linkParentChatsTable.id),
                            isNull(linkParentChatsTable.deletedAt)
                        )
                    )
                )
            )
            .orderBy(
                asc(imageGenerationLinksTable.createdAt),
                asc(imageGenerationLinksTable.messageId)
            )
            .limit(1);
        if (!link) {
            return null;
        }
        await ensureDeliveryState(tx, { agentId: row.agentId, serverId: row.serverId });
        await enqueueInboxItem(tx, {
            agentId: row.agentId,
            chatId: link.chatId,
            content: imageGenerationFailureNoticeText(row),
            dedupeKey: `image-generation-failed:${row.id}`,
            serverId: row.serverId,
            source: imageGenerationFailedInboxSource,
        });
        return { agentId: row.agentId, serverId: row.serverId };
    });
}

export function imageGenerationFailureNoticeText(
    row: Pick<ImageGenerationRow, 'failureReason' | 'id' | 'modelDisplayName'>
): string {
    return [
        `⚠️ Image generation failed: ${row.modelDisplayName}`,
        formatImageGenerationLink(row.id),
        `Reason: ${row.failureReason ?? 'The Server could not finish this image.'}`,
        'Next: tell the person it failed; if a retry would help, run haus image generate with another model.',
    ].join('\n');
}

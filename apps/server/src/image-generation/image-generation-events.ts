import { and, asc, eq, inArray } from 'drizzle-orm';
import { liveChat } from '../chats/link-visibility.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable, imageGenerationLinksTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { imageGenerationUpdatedTopic } from '../realtime/topics.ts';

export async function prepareImageGenerationEvents(
    db: Pick<HausDatabase, 'select'>,
    input: { generationIds: string[]; serverId: string }
) {
    if (input.generationIds.length === 0) {
        return [] satisfies PreparedRealtimeEvent[];
    }
    const links = await db
        .select({
            chatId: imageGenerationLinksTable.chatId,
            generationId: imageGenerationLinksTable.generationId,
            messageId: imageGenerationLinksTable.messageId,
        })
        .from(imageGenerationLinksTable)
        .innerJoin(
            chatsTable,
            and(
                eq(chatsTable.serverId, imageGenerationLinksTable.serverId),
                eq(chatsTable.id, imageGenerationLinksTable.chatId)
            )
        )
        .where(
            and(
                eq(imageGenerationLinksTable.serverId, input.serverId),
                inArray(imageGenerationLinksTable.generationId, input.generationIds),
                liveChat
            )
        )
        .orderBy(
            asc(imageGenerationLinksTable.createdAt),
            asc(imageGenerationLinksTable.messageId)
        );
    return links.map((link) =>
        imageGenerationUpdatedTopic.prepare({
            chatId: link.chatId,
            generationId: link.generationId,
            messageId: link.messageId,
            serverId: input.serverId,
        })
    );
}

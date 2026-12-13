import { and, eq, exists, inArray, or, type SQL, sql } from 'drizzle-orm';
import {
    type LinkViewer,
    linkChatVisibleSql,
    linkParentChatsTable,
} from '../chats/link-visibility.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    chatsTable,
    imageGenerationLinksTable,
    imageGenerationsTable,
} from '../postgres/schema.ts';

export type ImageGenerationViewer = LinkViewer;

export function imageGenerationVisibleSql(
    db: Pick<HausDatabase, 'select'>,
    serverId: string,
    viewer: ImageGenerationViewer
) {
    const linked = exists(
        db
            .select({ one: sql`1` })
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
                    eq(imageGenerationLinksTable.serverId, imageGenerationsTable.serverId),
                    eq(imageGenerationLinksTable.generationId, imageGenerationsTable.id),
                    linkChatVisibleSql(serverId, viewer)
                )
            )
    );
    return (
        viewer.kind === 'agent'
            ? (or(eq(imageGenerationsTable.agentId, viewer.agentId), linked) as SQL)
            : linked
    ) satisfies SQL;
}

export async function isVisibleGeneratedImage(
    db: Pick<HausDatabase, 'select'>,
    input: { attachmentId: string; serverId: string; viewer: ImageGenerationViewer }
) {
    const [row] = await db
        .select({ id: imageGenerationsTable.id })
        .from(imageGenerationsTable)
        .where(
            and(
                eq(imageGenerationsTable.serverId, input.serverId),
                eq(imageGenerationsTable.attachmentId, input.attachmentId),
                eq(imageGenerationsTable.state, 'ready'),
                imageGenerationVisibleSql(db, input.serverId, input.viewer)
            )
        )
        .limit(1);
    return Boolean(row);
}

export async function readVisibleImageGenerationIds(
    db: Pick<HausDatabase, 'select'>,
    input: { generationIds: string[]; serverId: string; viewer: ImageGenerationViewer }
) {
    if (input.generationIds.length === 0) {
        return new Set<string>();
    }
    const rows = await db
        .select({ id: imageGenerationsTable.id })
        .from(imageGenerationsTable)
        .where(
            and(
                eq(imageGenerationsTable.serverId, input.serverId),
                inArray(imageGenerationsTable.id, input.generationIds),
                imageGenerationVisibleSql(db, input.serverId, input.viewer)
            )
        );
    return new Set(rows.map(({ id }) => id));
}

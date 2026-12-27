import { and, eq, isNull, type SQL, sql } from 'drizzle-orm';
import { visibleChatSql } from '../agent-api/message-view.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatsTable } from '../postgres/schema.ts';
import { taskProjectLive } from '../tasks/task-chat-project.ts';
import { visibleChats } from './chat-visibility.ts';

export type LinkViewer = { kind: 'agent'; agentId: string } | { kind: 'user'; userId: string };

export const liveChat = and(isNull(chatsTable.deletedAt), taskProjectLive) as SQL;

export function linkChatVisibleSql(serverId: string, viewer: LinkViewer) {
    if (viewer.kind === 'agent') {
        return and(liveChat, visibleChatSql({ agentId: viewer.agentId, serverId })) as SQL;
    }
    return and(
        liveChat,
        sql`exists (
            select 1 from server_memberships viewer_membership
            where viewer_membership.server_id = ${serverId}
                and viewer_membership.user_id = ${viewer.userId}
                and viewer_membership.revoked_at is null
        )`,
        visibleChats(viewer.userId)
    ) as SQL;
}

export async function isLiveChat(
    db: Pick<HausDatabase, 'select'>,
    input: { chatId: string; serverId: string }
) {
    const [chat] = await db
        .select({ id: chatsTable.id })
        .from(chatsTable)
        .where(
            and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId), liveChat)
        )
        .limit(1);
    return chat !== undefined;
}

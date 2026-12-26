import { and, eq, getTableColumns, inArray } from 'drizzle-orm';
import { readMessageAttachments } from '../attachments/message-attachments.ts';
import { readMessageCauses } from '../automations/message-cause-read.ts';
import { listMessageClaimMap } from '../claims/claim-shape.ts';
import { readMessageDriveCitations } from '../drive/citations.ts';
import { readLinkedImageGenerations } from '../image-generation/linked-image-generations.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    chatMessagesTable,
    serverMembershipsTable,
    usersTable,
} from '../postgres/schema.ts';
import { readMessageTaskLinks } from '../tasks/task-reference-links.ts';
import { readMessageBodies } from './message-bodies.ts';
import { readMessageChannelPosts } from './message-channel-posts.ts';
import { readChatMessageReactions } from './message-reactions.ts';
import { readStoredAuthorProfile, toChatMessage } from './message-shape.ts';
import { readInlineReplyContexts } from './reply-context.ts';

export async function readMessagesById(db: HausDatabase, serverId: string, messageIds: string[]) {
    if (messageIds.length === 0) {
        return new Map();
    }
    const rows = await db
        .select({
            ...getTableColumns(chatMessagesTable),
            authorAgentAvatarId: agentsTable.avatarId,
            authorAgentDescription: agentsTable.description,
            authorAgentDisplayName: agentsTable.displayName,
            authorAgentRetiredAt: agentsTable.retiredAt,
            authorUserAvatarId: usersTable.avatarId,
            authorUserDescription: usersTable.description,
            authorUserDisplayName: usersTable.displayName,
            authorUserRevokedAt: serverMembershipsTable.revokedAt,
        })
        .from(chatMessagesTable)
        .leftJoin(
            agentsTable,
            and(
                eq(agentsTable.serverId, chatMessagesTable.serverId),
                eq(agentsTable.id, chatMessagesTable.authorAgentId)
            )
        )
        .leftJoin(usersTable, eq(usersTable.id, chatMessagesTable.authorUserId))
        .leftJoin(
            serverMembershipsTable,
            and(
                eq(serverMembershipsTable.serverId, chatMessagesTable.serverId),
                eq(serverMembershipsTable.userId, chatMessagesTable.authorUserId)
            )
        )
        .where(
            and(eq(chatMessagesTable.serverId, serverId), inArray(chatMessagesTable.id, messageIds))
        );
    const foundIds = rows.map((row) => row.id);
    const [
        attachments,
        claims,
        causes,
        bodies,
        channelPosts,
        images,
        reactions,
        replies,
        taskLinks,
        citations,
    ] = await Promise.all([
        readMessageAttachments(db, serverId, foundIds),
        listMessageClaimMap(db, serverId, foundIds),
        readMessageCauses(db, serverId, foundIds),
        readMessageBodies(db, serverId, foundIds),
        readMessageChannelPosts(db, serverId, foundIds),
        readLinkedImageGenerations(db, serverId, foundIds),
        readChatMessageReactions(db, serverId, foundIds),
        readInlineReplyContexts(db, serverId, rows),
        readMessageTaskLinks(db, serverId, foundIds),
        readMessageDriveCitations(db, serverId, foundIds),
    ]);
    return new Map(
        rows.map((row) => [
            row.id,
            {
                ...toChatMessage(row, {
                    attachments: attachments.get(row.id) ?? [],
                    authorProfile: readStoredAuthorProfile(row),
                    body: bodies.get(row.id),
                    cause: causes.get(row.id),
                    channelPosts: channelPosts.get(row.id),
                    driveCitations: citations.get(row.id),
                    imageGenerations: images.get(row.id),
                    reactions: reactions.get(row.id),
                    reply: replies.get(row.id) ?? null,
                    taskLinks: taskLinks.get(row.id),
                }),
                claim: claims.get(row.id) ?? null,
            },
        ])
    );
}

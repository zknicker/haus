import type { AttachmentMetadata, ChatMessage, MessageBody } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import { readMessageAttachments } from '../attachments/message-attachments.ts';
import { readMessageDriveCitations } from '../drive/citations.ts';
import { readLinkedImageGenerations } from '../image-generation/linked-image-generations.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable } from '../postgres/schema.ts';
import { readMessageTaskLinks } from '../tasks/task-reference-links.ts';
import { readMessageBodies } from './message-bodies.ts';
import { readMessageChannelPosts } from './message-channel-posts.ts';
import { readChatMessageReactions } from './message-reactions.ts';
import { readInlineReplyContext } from './reply-context.ts';

export async function readMessageRelations(
    db: Pick<HausDatabase, 'select'>,
    serverId: string,
    messageId: string
) {
    const attachments = await readMessageAttachments(db, serverId, [messageId]);
    const images = await readLinkedImageGenerations(db, serverId, [messageId]);
    const reactions = await readChatMessageReactions(db, serverId, [messageId]);
    const taskLinks = await readMessageTaskLinks(db, serverId, [messageId]);
    const bodies = await readMessageBodies(db, serverId, [messageId]);
    const channelPosts = await readMessageChannelPosts(db, serverId, [messageId]);
    const citations = await readMessageDriveCitations(db, serverId, [messageId]);
    const [message] = await db
        .select({
            id: chatMessagesTable.id,
            replyRootMessageId: chatMessagesTable.replyRootMessageId,
            replyToMessageId: chatMessagesTable.replyToMessageId,
        })
        .from(chatMessagesTable)
        .where(and(eq(chatMessagesTable.serverId, serverId), eq(chatMessagesTable.id, messageId)))
        .limit(1);
    return {
        attachments: attachments.get(messageId) ?? [],
        body: bodies.get(messageId),
        channelPosts: channelPosts.get(messageId),
        driveCitations: citations.get(messageId) ?? [],
        imageGenerations: images.get(messageId) ?? [],
        reactions: reactions.get(messageId),
        reply: message ? await readInlineReplyContext(db, serverId, message) : null,
        taskLinks: taskLinks.get(messageId) ?? [],
    } satisfies {
        attachments: AttachmentMetadata[];
        body: MessageBody | undefined;
        channelPosts: ChatMessage['channelPosts'] | undefined;
        driveCitations: ChatMessage['driveCitations'];
        imageGenerations: ChatMessage['imageGenerations'];
        reactions: ChatMessage['reactions'] | undefined;
        reply: ChatMessage['reply'];
        taskLinks: ChatMessage['taskLinks'];
    };
}

import { and, eq, or, sql } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable } from '../postgres/schema.ts';
import { readBareReferenceTokens } from './bare-reference-tokens.ts';

export interface MessageReferenceTarget {
    chatId: string;
    messageId: string;
}

export async function readReferencedMessages(
    db: Pick<HausDatabase, 'select'>,
    serverId: string,
    content: string,
    channels: { id: string; name: string }[]
): Promise<MessageReferenceTarget[]> {
    const conditions = readBareReferenceTokens(content).flatMap((token) => {
        const shortId = token.messageShortId;
        if (!shortId) {
            return [];
        }
        return channels
            .filter((channel) => channel.name.toLocaleLowerCase('en-US') === token.key)
            .map((channel) =>
                and(
                    eq(chatMessagesTable.chatId, channel.id),
                    or(
                        eq(chatMessagesTable.id, shortId),
                        sql`starts_with(lower(${chatMessagesTable.id}), ${`msg_${shortId}`.toLowerCase()})`
                    )
                )
            );
    });
    if (conditions.length === 0) {
        return [];
    }
    return await db
        .select({ chatId: chatMessagesTable.chatId, messageId: chatMessagesTable.id })
        .from(chatMessagesTable)
        .where(and(eq(chatMessagesTable.serverId, serverId), or(...conditions)));
}

export function resolveMessageReference(
    messages: MessageReferenceTarget[],
    chatId: string,
    reference: string
) {
    const matches = new Set(
        messages
            .filter((message) => {
                if (message.chatId !== chatId) {
                    return false;
                }
                if (message.messageId === reference) {
                    return true;
                }
                if (!message.messageId.startsWith('msg_')) {
                    return false;
                }
                const short = message.messageId.slice(4, 12);
                return (
                    short === reference ||
                    (/^msg_[a-fA-F0-9]{32}$/u.test(message.messageId) &&
                        short.toLowerCase() === reference.toLowerCase())
                );
            })
            .map((message) => message.messageId)
    );
    return matches.size === 1 ? [...matches][0] : null;
}

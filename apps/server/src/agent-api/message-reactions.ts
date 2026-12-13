import { readChatMessageReactions } from '../chats/message-reactions.ts';
import type { HausDatabase } from '../postgres/connection.ts';

export async function readMessageReactions(
    db: HausDatabase,
    serverId: string,
    messageIds: string[]
) {
    const reactionsByMessage = await readChatMessageReactions(db, serverId, messageIds);
    return new Map(
        [...reactionsByMessage].map(([messageId, reactions]) => [
            messageId,
            reactions.map(({ actors, emoji }) => ({
                actors: actors.map(({ handle, id }) => ({ handle, id })),
                emoji,
            })),
        ])
    );
}

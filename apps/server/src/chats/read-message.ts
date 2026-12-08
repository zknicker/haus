import type { ChatMessageEntity, ChatMessageInput } from '@haus/api';
import { asc, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { chatMessagesTable } from '../postgres/schema.ts';
import { listTaskPreviews } from '../tasks/task-previews.ts';
import type { HausUser } from '../users/haus-user.ts';
import { requireChatAccess } from './chat-access.ts';
import { projectChatMessages } from './project-messages.ts';
import { selectMessageRows } from './select-message-page.ts';

export async function readChatMessage(
    db: HausDatabase,
    member: HausUser | null,
    input: ChatMessageInput
): Promise<ChatMessageEntity | null> {
    await requireChatAccess(db, member, input);

    const rows = await selectMessageRows(
        db,
        [
            eq(chatMessagesTable.serverId, input.serverId),
            eq(chatMessagesTable.chatId, input.chatId),
            eq(chatMessagesTable.id, input.messageId),
        ],
        asc(chatMessagesTable.sequence),
        1
    );
    const [message] = await projectChatMessages(db, input, rows);
    if (!message) {
        return null;
    }
    return {
        message,
        tasks: member
            ? await listTaskPreviews(db, member.id, {
                  chatId: input.chatId,
                  originMessageIds: [message.id],
                  serverId: input.serverId,
              })
            : [],
    };
}

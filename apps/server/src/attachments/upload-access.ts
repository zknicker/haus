import { requireChatWriteAccess } from '../chats/chat-access.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';

export async function requireUploadAccess(
    db: Pick<HausDatabase, 'select'>,
    member: HausUser | null,
    { chatId, serverId }: { chatId: string | null; serverId: string }
) {
    if (chatId === null) {
        await requireServerMembership(db, member, serverId);
        return;
    }
    await requireChatWriteAccess(db, member, { chatId, serverId });
}

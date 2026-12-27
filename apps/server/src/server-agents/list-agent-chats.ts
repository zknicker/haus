import { listChats } from '../chats/list-chats.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import type { HausUser } from '../users/haus-user.ts';

export async function listAgentChats(
    db: HausDatabase,
    member: HausUser | null,
    input: { agentId: string; serverId: string }
) {
    const visibleChats = await listChats(db, member, input.serverId);
    return visibleChats.filter(
        (chat) =>
            chat.peerAgentId === input.agentId || chat.participantAgentIds.includes(input.agentId)
    );
}

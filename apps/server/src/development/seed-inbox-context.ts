import { and, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatsTable } from '../postgres/schema.ts';
import { findDevelopmentComputer } from './seed-computer-attachment.ts';

export interface InboxSeedContext {
    allChatId: string;
    blippyDmChatId: string;
    blippyId: string;
    computerId: string;
    productChatId: string;
    serverId: string;
    tinyDmChatId: string;
    tinyId: string;
    userId: string;
}

export async function findInboxSeedContext(
    tx: HausDatabase,
    input: { serverId: string; userId: string }
): Promise<InboxSeedContext | null> {
    const agents = await tx
        .select({ handle: agentsTable.handle, id: agentsTable.id })
        .from(agentsTable)
        .where(and(eq(agentsTable.serverId, input.serverId), isNull(agentsTable.retiredAt)));
    const chats = await tx
        .select({
            captainAgentId: chatsTable.captainAgentId,
            id: chatsTable.id,
            name: chatsTable.name,
        })
        .from(chatsTable)
        .where(eq(chatsTable.serverId, input.serverId));
    const computer = await findDevelopmentComputer(tx, input.serverId);
    const agentIdByHandle = new Map(agents.map((agent) => [agent.handle, agent.id]));
    const blippyId = agentIdByHandle.get('blippy');
    const tinyId = agentIdByHandle.get('tiny');
    const chatIdByName = new Map(
        chats.flatMap((chat) => (chat.name ? [[chat.name, chat.id]] : []))
    );
    const chatIdByDmAgentId = new Map(
        chats.flatMap((chat) => (chat.captainAgentId ? [[chat.captainAgentId, chat.id]] : []))
    );

    const allChatId = chatIdByName.get('all');
    const productChatId = chatIdByName.get('product');
    const blippyDmChatId = blippyId ? chatIdByDmAgentId.get(blippyId) : undefined;
    const tinyDmChatId = tinyId ? chatIdByDmAgentId.get(tinyId) : undefined;

    if (
        !(
            computer &&
            blippyId &&
            tinyId &&
            allChatId &&
            productChatId &&
            blippyDmChatId &&
            tinyDmChatId
        )
    ) {
        return null;
    }

    return {
        allChatId,
        blippyDmChatId,
        blippyId,
        computerId: computer.id,
        productChatId,
        serverId: input.serverId,
        tinyDmChatId,
        tinyId,
        userId: input.userId,
    };
}

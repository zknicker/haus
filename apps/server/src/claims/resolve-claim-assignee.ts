import { and, eq, isNull } from 'drizzle-orm';
import { readChatLane } from '../chats/chat-lane.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, chatsTable } from '../postgres/schema.ts';

export class InvalidClaimAssigneeError extends Error {
    constructor(message: string) {
        super(message);
        this.name = 'InvalidClaimAssigneeError';
    }
}

export interface ResolvedClaimAssignee {
    agentId: null | string;
    handle: null | string;
}

export async function resolveClaimAssignee(
    db: HausDatabase,
    input: {
        assignee: { agentId: string } | null;
        chatId: string;
        serverId: string;
    }
) {
    if (!input.assignee) {
        return { agentId: null, handle: null } satisfies ResolvedClaimAssignee;
    }

    const agentId = input.assignee.agentId;
    const [agent] = await db
        .select({ handle: agentsTable.handle })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, input.serverId),
                eq(agentsTable.id, agentId),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    if (!agent) {
        throw new InvalidClaimAssigneeError(
            'The assigned Agent must be an active Agent on this Server.'
        );
    }
    const participates = await agentTakesPartInChat(db, {
        agentId,
        chatId: input.chatId,
        serverId: input.serverId,
    });
    if (!participates) {
        throw new InvalidClaimAssigneeError('The assigned Captain must be in this channel.');
    }
    return { agentId, handle: agent.handle } satisfies ResolvedClaimAssignee;
}

async function agentTakesPartInChat(
    db: HausDatabase,
    input: { agentId: string; chatId: string; serverId: string }
) {
    const [chat] = await db
        .select({ captainAgentId: chatsTable.captainAgentId, kind: chatsTable.kind })
        .from(chatsTable)
        .where(and(eq(chatsTable.serverId, input.serverId), eq(chatsTable.id, input.chatId)))
        .limit(1);
    if (!chat) {
        return false;
    }
    if (chat.kind === 'captain') {
        return chat.captainAgentId === input.agentId;
    }
    if (chat.kind === 'dm') {
        return false;
    }
    const lane = await readChatLane(db, input);
    if (!lane || lane.members.some((agent) => agent.id === input.agentId)) {
        return true;
    }
    return lane.kind === 'task' && !lane.everyone.some((agent) => agent.id === input.agentId);
}

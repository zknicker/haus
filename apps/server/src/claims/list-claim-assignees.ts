import type { ClaimAssignee } from '@haus/api';
import { and, asc, eq, isNull } from 'drizzle-orm';
import { avatarUrlFor } from '../avatars/avatar-url.ts';
import { requireChatAccess } from '../chats/chat-access.ts';
import { readChatLane } from '../chats/chat-lane.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { ClaimNotFoundError } from './claim-errors.ts';
import { findMessageClaim } from './claim-shape.ts';

export async function listClaimAssignees(
    db: HausDatabase,
    member: HausUser | null,
    input: { messageId: string; serverId: string }
): Promise<ClaimAssignee[]> {
    await requireServerMembership(db, member, input.serverId);
    const claim = await findMessageClaim(db, input.serverId, input.messageId);
    if (!claim) {
        throw new ClaimNotFoundError();
    }
    const chat = await requireChatAccess(db, member, {
        chatId: claim.chatId,
        serverId: input.serverId,
    });
    const agents = await listAssignableAgents(db, {
        captainAgentId: chat.captainAgentId,
        kind: chat.kind,
        serverId: input.serverId,
    });
    const lane = await readChatLane(db, { chatId: claim.chatId, serverId: input.serverId });
    if (!lane) {
        return agents;
    }
    const members = new Set(lane.members.map((agent) => agent.id));
    return agents.filter((agent) => members.has(agent.agentId));
}

async function listAssignableAgents(
    db: HausDatabase,
    input: { captainAgentId: null | string; kind: string; serverId: string }
): Promise<ClaimAssignee[]> {
    const selection = {
        agentId: agentsTable.id,
        avatarId: agentsTable.avatarId,
        displayName: agentsTable.displayName,
        handle: agentsTable.handle,
    };
    // A retired Agent will never wake, so it must never be offered.
    const active = and(
        eq(agentsTable.serverId, input.serverId),
        isNull(agentsTable.retiredAt),
        eq(agentsTable.kind, 'captain')
    );
    const rows =
        input.kind === 'captain'
            ? input.captainAgentId
                ? await db
                      .select(selection)
                      .from(agentsTable)
                      .where(and(active, eq(agentsTable.id, input.captainAgentId)))
                : []
            : await db
                  .select(selection)
                  .from(agentsTable)
                  .where(active)
                  .orderBy(asc(agentsTable.displayName));

    return rows.map((row): ClaimAssignee => ({
        agentId: row.agentId,
        avatarUrl: avatarUrlFor(row.avatarId),
        displayName: row.displayName,
        handle: row.handle,
    }));
}

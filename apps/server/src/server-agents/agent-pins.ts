import type { AgentPins, SetAgentPinnedInput } from '@haus/api';
import { and, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, agentUnpinsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { AgentConfigDeniedError } from './agent-config-errors.ts';

export async function listAgentPins(db: HausDatabase, member: HausUser | null, serverId: string) {
    await requireServerMembership(db, member, serverId);
    const rows = await db
        .select({ agentId: agentUnpinsTable.agentId })
        .from(agentUnpinsTable)
        .where(
            and(
                eq(agentUnpinsTable.serverId, serverId),
                eq(agentUnpinsTable.userId, member?.id ?? '')
            )
        )
        .orderBy(agentUnpinsTable.agentId);
    return { unpinnedAgentIds: rows.map((row) => row.agentId) } satisfies AgentPins;
}

export async function setAgentPinned(
    db: HausDatabase,
    member: HausUser | null,
    input: SetAgentPinnedInput
) {
    await requireServerMembership(db, member, input.serverId);
    if (!member) {
        throw new AgentConfigDeniedError('Sign in to pin a Captain.');
    }
    const [captain] = await db
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, input.serverId),
                eq(agentsTable.id, input.agentId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    if (!captain) {
        throw new AgentConfigDeniedError('No Captain exists with that id.');
    }

    if (input.pinned) {
        await db
            .delete(agentUnpinsTable)
            .where(
                and(
                    eq(agentUnpinsTable.serverId, input.serverId),
                    eq(agentUnpinsTable.userId, member.id),
                    eq(agentUnpinsTable.agentId, input.agentId)
                )
            );
    } else {
        await db
            .insert(agentUnpinsTable)
            .values({ agentId: input.agentId, serverId: input.serverId, userId: member.id })
            .onConflictDoNothing();
    }
    return listAgentPins(db, member, input.serverId);
}

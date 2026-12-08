import type { AgentConnectionAdmin, SetAgentConnectionAdminInput } from '@haus/api';
import { and, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { HausUser } from '../users/haus-user.ts';
import { AgentConfigDeniedError } from './agent-config-errors.ts';

export async function setAgentConnectionAdmin(
    db: HausDatabase,
    member: HausUser | null,
    input: SetAgentConnectionAdminInput
): Promise<AgentConnectionAdmin> {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const access = await requireServerMembership(tx, member, input.serverId);
        if (!member || (access.role !== 'owner' && access.role !== 'admin')) {
            throw new AgentConfigDeniedError(
                'Only a Server Owner or Admin can make an Agent a connection admin.'
            );
        }
        const [updated] = await tx
            .update(agentsTable)
            .set({ connectionAdmin: input.connectionAdmin })
            .where(
                and(
                    eq(agentsTable.serverId, input.serverId),
                    eq(agentsTable.id, input.agentId),
                    isNull(agentsTable.retiredAt)
                )
            )
            .returning({ agentId: agentsTable.id, connectionAdmin: agentsTable.connectionAdmin });
        if (!updated) {
            throw new AgentConfigDeniedError('No configured Agent exists with that id.');
        }
        return updated;
    });
}

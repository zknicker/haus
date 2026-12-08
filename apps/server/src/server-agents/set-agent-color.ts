import type { SetAgentColorInput } from '@haus/api';
import { and, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import type { HausUser } from '../users/haus-user.ts';
import { AgentConfigDeniedError } from './agent-config-errors.ts';
import { queryAgents } from './query-agents.ts';

export async function setAgentColor(
    db: HausDatabase,
    member: HausUser | null,
    input: SetAgentColorInput
) {
    const server = await requireServerMembership(db, member, input.serverId);
    if (!member || (server.role !== 'owner' && server.role !== 'admin')) {
        throw new AgentConfigDeniedError('Only a Server Owner or Admin can edit an Agent.');
    }

    const [updated] = await db
        .update(agentsTable)
        .set({ color: input.color })
        .where(
            and(
                eq(agentsTable.serverId, input.serverId),
                eq(agentsTable.id, input.agentId),
                eq(agentsTable.kind, 'captain'),
                isNull(agentsTable.retiredAt)
            )
        )
        .returning({ id: agentsTable.id });
    if (!updated) {
        throw new AgentConfigDeniedError('No configured Agent exists with that id.');
    }

    const [agent] = await queryAgents(db, member, input.serverId, input.agentId);
    if (!agent) {
        throw new AgentConfigDeniedError('No configured Agent exists with that id.');
    }
    return agent;
}

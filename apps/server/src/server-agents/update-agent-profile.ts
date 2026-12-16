import type { UpdateAgentProfileInput } from '@haus/api';
import { and, eq, isNull } from 'drizzle-orm';
import { enqueueRenameAnnouncement } from '../agent-delivery/rename-announcement.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { HausUser } from '../users/haus-user.ts';
import { AgentConfigDeniedError } from './agent-config-errors.ts';
import { assertAgentDescriptionWrite } from './errors.ts';
import { queryAgents } from './query-agents.ts';
import { renameCaptain } from './rename-captain.ts';

export async function updateAgentProfile(
    db: HausDatabase,
    member: HausUser | null,
    input: UpdateAgentProfileInput
) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const server = await requireServerMembership(tx, member, input.serverId);
        if (!member || (server.role !== 'owner' && server.role !== 'admin')) {
            throw new AgentConfigDeniedError('Only a Server Owner or Admin can edit an Agent.');
        }
        const target = and(
            eq(agentsTable.serverId, input.serverId),
            eq(agentsTable.id, input.agentId),
            eq(agentsTable.kind, 'captain'),
            isNull(agentsTable.retiredAt)
        );
        const [identity] = await tx
            .select({
                displayName: agentsTable.displayName,
                description: agentsTable.description,
                handle: agentsTable.handle,
                computerId: agentsTable.computerId,
            })
            .from(agentsTable)
            .where(target)
            .for('update');
        if (!identity?.computerId) {
            throw new AgentConfigDeniedError('No configured Captain exists with that id.');
        }
        assertAgentDescriptionWrite(input.description, identity.description);
        if (input.handleChange) {
            await renameCaptain(
                tx,
                {
                    serverId: input.serverId,
                    agentId: input.agentId,
                    computerId: identity.computerId,
                    handle: identity.handle,
                },
                input.handleChange
            );
        }
        await tx
            .update(agentsTable)
            .set({
                description: input.description,
                displayName: input.displayName,
            })
            .where(target);
        const [agent] = await queryAgents(tx, member, input.serverId, input.agentId);
        if (!agent) {
            throw new AgentConfigDeniedError('No configured Agent exists with that id.');
        }
        const renamed =
            identity.displayName !== agent.displayName || identity.handle !== agent.handle;
        if (renamed) {
            await enqueueRenameAnnouncement(tx, identity, agent);
        }
        return { agent, renamed };
    });
}

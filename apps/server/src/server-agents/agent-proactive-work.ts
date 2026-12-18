import type { SetAgentProactiveWorkInput } from '@haus/api';
import { and, eq, isNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable } from '../postgres/schema.ts';
import { requireServerMembership } from '../servers/server-access.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import type { HausUser } from '../users/haus-user.ts';
import { AgentConfigDeniedError } from './agent-config-errors.ts';

export async function setAgentProactiveWork(
    db: HausDatabase,
    member: HausUser | null,
    input: SetAgentProactiveWorkInput
) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, input.serverId);
        const access = await requireServerMembership(tx, member, input.serverId);
        if (!member || (access.role !== 'owner' && access.role !== 'admin')) {
            throw new AgentConfigDeniedError(
                'Only a Server Owner or Admin can change proactive work.'
            );
        }
        const [updated] = await tx
            .update(agentsTable)
            .set({ proactiveWork: input.proactiveWork })
            .where(
                and(
                    eq(agentsTable.serverId, input.serverId),
                    eq(agentsTable.id, input.agentId),
                    eq(agentsTable.kind, 'captain'),
                    isNull(agentsTable.retiredAt)
                )
            )
            .returning({ agentId: agentsTable.id, proactiveWork: agentsTable.proactiveWork });
        if (!updated) {
            throw new AgentConfigDeniedError('No configured Captain exists with that id.');
        }
        return updated;
    });
}

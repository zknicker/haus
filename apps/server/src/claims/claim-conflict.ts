import type { ClaimConflict } from '@haus/api';
import { and, eq } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import { agentsTable, type messageClaimsTable } from '../postgres/schema.ts';

type ClaimConflictReader = Pick<HausDatabase, 'select'>;
type ClaimRow = typeof messageClaimsTable.$inferSelect;

const blockedActions = ['start_conflicting_execution'];

const unblockedActionExamples = [
    'reading the claim and its conversation',
    'replying inline with findings, questions, or review',
    'claiming a different claim in this lane',
    'raising the routing with the people in the original Chat',
];

export async function buildClaimConflict(
    db: ClaimConflictReader,
    serverId: string,
    claim: ClaimRow,
    observedAt: Date
) {
    return {
        blockedActions,
        claimedAt: claim.claimedAt?.toISOString() ?? null,
        conflictScope: 'implementation_execution',
        currentAssignee: await resolveHolder(db, serverId, claim),
        kind: 'claim_conflict',
        observedAt: observedAt.toISOString(),
        status: claim.status,
        unblockedActionExamples,
    } satisfies ClaimConflict;
}

async function resolveHolder(db: ClaimConflictReader, serverId: string, claim: ClaimRow) {
    if (claim.assigneeAgentId) {
        const [agent] = await db
            .select({ handle: agentsTable.handle })
            .from(agentsTable)
            .where(
                and(eq(agentsTable.serverId, serverId), eq(agentsTable.id, claim.assigneeAgentId))
            )
            .limit(1);
        return {
            name: agent?.handle ?? null,
            type: 'agent',
        } satisfies ClaimConflict['currentAssignee'];
    }
    return null;
}

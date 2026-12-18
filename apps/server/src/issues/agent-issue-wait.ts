import { sameIssueActor, type AgentIssueWaitInput } from '@haus/api';
import { and, eq, ne } from 'drizzle-orm';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { decisionsTable, issueWaitsTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { forgePilotEnabled, isForgePilotAgent } from './forge-pilot-config.ts';
import { IssueInvariantError } from './issue-errors.ts';
import { prepareIssueUpdatedEvent } from './issue-events.ts';
import { findIssueByCode, lockIssue, readIssue } from './issue-read.ts';
import { setIssueWait } from './issue-waits.ts';

export async function writeAgentIssueWait(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: AgentIssueWaitInput
) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, runner.serverId);
        const found = await findIssueByCode(tx, runner.serverId, input.code);
        const issue = await lockIssue(tx, runner.serverId, found.id);
        if (
            !forgePilotEnabled() ||
            !isForgePilotAgent(runner.agentId) ||
            !sameIssueActor(issue.assignee, { agentId: runner.agentId, kind: 'captain' })
        ) {
            throw new IssueInvariantError(
                'Only an enabled pilot Captain assigned to this Issue can record its wait.'
            );
        }
        if (issue.state.id === 'backlog' || issue.state.type === 'closed') {
            throw new IssueInvariantError(
                `${issue.code} is parked or closed, so it cannot record a wait.`
            );
        }
        const dependency = input.dependency
            ? await findIssueByCode(tx, runner.serverId, input.dependency)
            : null;
        if (dependency?.state.type === 'closed') {
            throw new IssueInvariantError(
                `${dependency.code} is already resolved, so it cannot be a wait dependency.`
            );
        }
        if (input.decisionId) {
            const [decision] = await tx
                .select({ id: decisionsTable.id })
                .from(decisionsTable)
                .where(
                    and(
                        eq(decisionsTable.serverId, runner.serverId),
                        eq(decisionsTable.id, input.decisionId),
                        eq(decisionsTable.askerAgentId, runner.agentId),
                        eq(decisionsTable.status, 'open')
                    )
                )
                .limit(1);
            const [other] = await tx
                .select({ id: issueWaitsTable.issueId })
                .from(issueWaitsTable)
                .where(
                    and(
                        eq(issueWaitsTable.serverId, runner.serverId),
                        eq(issueWaitsTable.decisionId, input.decisionId),
                        ne(issueWaitsTable.issueId, issue.id)
                    )
                )
                .limit(1);
            if (other) {
                throw new IssueInvariantError('This Decision already has a waiting Issue.');
            }
            if (!decision) {
                throw new IssueInvariantError(
                    'The linked Decision must be an open Decision asked by this Agent.'
                );
            }
        }
        const { decisionLinkChanged, reminderId } = await setIssueWait(tx, {
            decisionId: input.decisionId,
            dependencyIssueId: dependency?.id ?? null,
            issueId: issue.id,
            nextCheckAt: new Date(input.nextCheckAt),
            owner: { agentId: runner.agentId, kind: 'captain' },
            reason: input.reason,
            serverId: runner.serverId,
        });
        if (!reminderId) {
            throw new IssueInvariantError(
                'A wait needs a Captain chat message to schedule the next check.'
            );
        }
        const updated = await readIssue(tx, runner.serverId, issue.id);
        return { events: [prepareIssueUpdatedEvent(updated, decisionLinkChanged)], issue: updated };
    });
}

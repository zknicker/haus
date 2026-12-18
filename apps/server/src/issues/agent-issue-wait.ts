import type { AgentIssueWaitInput, IssueActor } from '@haus/api';
import { and, eq, isNull, ne } from 'drizzle-orm';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { decisionsTable, issueWaitsTable, tasksTable } from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { forgePilotEnabled, forgePilotAgentId } from './forge-pilot-config.ts';
import { IssueInvariantError } from './issue-errors.ts';
import { prepareIssueUpdatedEvent } from './issue-events.ts';
import { findIssueByCode, lockIssue } from './issue-read.ts';
import { setIssueWait } from './issue-waits.ts';
import type { IssueTx } from './issue-write.ts';

export async function writeAgentIssueWait(
    db: HausDatabase,
    runner: ResolvedRunner,
    input: AgentIssueWaitInput
) {
    return await db.transaction(async (tx) => {
        await lockServerRow(tx, runner.serverId);
        return await recordAgentIssueWait(tx, runner, input);
    });
}

export async function recordAgentIssueWait(
    tx: IssueTx,
    runner: ResolvedRunner,
    input: AgentIssueWaitInput
) {
    const { serverId } = runner;
    const found = await findIssueByCode(tx, serverId, input.code);
    const issue = await lockIssue(tx, serverId, found.id);
    const owner = issue.assignee;
    if (!owner || !forgePilotEnabled(issue.id) || !(await ownsPilotIssue(tx, runner, owner))) {
        throw new IssueInvariantError(
            'Only an enabled pilot Captain or its crew Task assigned to this Issue can record its wait.'
        );
    }
    if (issue.state.id === 'backlog' || issue.state.type === 'closed') {
        throw new IssueInvariantError(
            `${issue.code} is parked or closed, so it cannot record a wait.`
        );
    }
    const dependency = input.dependency
        ? await findIssueByCode(tx, serverId, input.dependency)
        : null;
    if (dependency?.state.type === 'closed') {
        throw new IssueInvariantError(
            `${dependency.code} is already resolved, so it cannot be a wait dependency.`
        );
    }
    const decision = input.decisionId
        ? await openDecision(tx, runner, input.decisionId, issue.id)
        : null;
    const { decisionLinkChanged, reminderId } = await setIssueWait(tx, {
        decisionId: decision?.id,
        dependencyIssueId: dependency?.id ?? null,
        issueId: issue.id,
        nextCheckAt: new Date(input.nextCheckAt),
        owner,
        reason: input.reason,
        serverId,
    });
    if (!reminderId) {
        throw new IssueInvariantError('A wait needs a chat message to schedule the next check.');
    }
    return { events: [prepareIssueUpdatedEvent(issue, decisionLinkChanged)], issue };
}

async function ownsPilotIssue(tx: IssueTx, runner: ResolvedRunner, owner: IssueActor) {
    if (owner.kind === 'captain') {
        return runner.agentId === forgePilotAgentId && owner.agentId === runner.agentId;
    }
    if (owner.kind !== 'task') {
        return false;
    }
    const [task] = await tx
        .select({ id: tasksTable.id })
        .from(tasksTable)
        .where(
            and(
                eq(tasksTable.serverId, runner.serverId),
                eq(tasksTable.id, owner.taskId),
                eq(tasksTable.agentId, runner.agentId),
                eq(tasksTable.captainId, forgePilotAgentId),
                isNull(tasksTable.archivedAt)
            )
        )
        .limit(1);
    return Boolean(task);
}

async function openDecision(tx: IssueTx, runner: ResolvedRunner, ref: string, issueId: string) {
    const [decision] = await tx
        .select({ id: decisionsTable.id })
        .from(decisionsTable)
        .where(
            and(
                eq(decisionsTable.serverId, runner.serverId),
                eq(ref.startsWith('msg_') ? decisionsTable.messageId : decisionsTable.id, ref),
                eq(decisionsTable.askerAgentId, runner.agentId),
                eq(decisionsTable.status, 'open')
            )
        )
        .limit(1);
    if (!decision) {
        throw new IssueInvariantError(
            'The linked Decision must be an open Decision asked by this Agent.'
        );
    }
    const [other] = await tx
        .select({ id: issueWaitsTable.issueId })
        .from(issueWaitsTable)
        .where(
            and(
                eq(issueWaitsTable.serverId, runner.serverId),
                eq(issueWaitsTable.decisionId, decision.id),
                ne(issueWaitsTable.issueId, issueId)
            )
        )
        .limit(1);
    if (other) {
        throw new IssueInvariantError('This Decision already has a waiting Issue.');
    }
    return decision;
}

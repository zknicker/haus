import { agentDecisionCreateInputSchema } from '@haus/api';
import { and, eq, isNull, lte } from 'drizzle-orm';
import { publishCommittedAgentActivity } from '../agent-delivery/activity-events.ts';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import type { ResolvedRunner } from '../computers/runner-credentials.ts';
import { createDecision } from '../decisions/create-decision.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentsTable,
    googleApprovalsTable,
    serverMembershipsTable,
    tasksTable,
} from '../postgres/schema.ts';
import { publishRealtime } from '../realtime/topic.ts';
import { googleStopped, type GoogleChallenge } from '../server-mcp/google-workspace.ts';
import type { ServerPostCommitWork } from '../server-post-commit-work.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { formatCaptainTarget } from './resolve-target.ts';

export interface GoogleDecisionServices {
    db: HausDatabase;
    agentDelivery: AgentDelivery;
    postCommitWork: ServerPostCommitWork;
}

export async function requestGoogleDecision(
    services: GoogleDecisionServices,
    runner: ResolvedRunner,
    challenge: GoogleChallenge
) {
    const { db, agentDelivery, postCommitWork } = services;
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const result = await db.transaction(async (tx) => {
        await lockServerRow(tx, runner.serverId);
        await tx
            .delete(googleApprovalsTable)
            .where(
                and(
                    eq(googleApprovalsTable.connectionId, challenge.connectionId),
                    lte(googleApprovalsTable.expiresAt, new Date())
                )
            );
        const [prior] = await tx
            .select({ id: googleApprovalsTable.decisionId })
            .from(googleApprovalsTable)
            .where(eq(googleApprovalsTable.binding, challenge.binding));
        if (prior) {
            return null;
        }
        const [actor] = await tx
            .select({
                handle: agentsTable.handle,
                shortId: tasksTable.shortId,
                kind: agentsTable.kind,
            })
            .from(agentsTable)
            .leftJoin(tasksTable, eq(tasksTable.agentId, agentsTable.id))
            .where(
                and(
                    eq(agentsTable.id, runner.agentId),
                    eq(agentsTable.serverId, runner.serverId),
                    isNull(agentsTable.retiredAt)
                )
            );
        const [person] = await tx
            .select({ handle: serverMembershipsTable.handle })
            .from(serverMembershipsTable)
            .where(
                and(
                    eq(serverMembershipsTable.userId, challenge.operatorId),
                    eq(serverMembershipsTable.serverId, runner.serverId),
                    isNull(serverMembershipsTable.revokedAt)
                )
            );
        if (!person?.handle || !actor || (actor.kind === 'task' ? !actor.shortId : !actor.handle)) {
            return null;
        }
        const input = agentDecisionCreateInputSchema.safeParse({
            addresseeHandle: person.handle,
            nonce: crypto.randomUUID(),
            target:
                actor.kind === 'task' ? 'task:' + actor.shortId : formatCaptainTarget(actor.handle),
            question: challenge.title,
            evidence: challenge.preview,
            options: ['Don’t allow', 'Allow once'],
            recommendedIndex: 0,
            dueAt: expiresAt.toISOString(),
        });
        if (!input.success) {
            return null;
        }
        const created = await createDecision(tx, runner, input.data, agentDelivery);
        if (created.receipt.decision.addresseeUserId !== challenge.operatorId) {
            throw new Error('Google account reviewer changed.');
        }
        await tx.insert(googleApprovalsTable).values({
            binding: challenge.binding,
            connectionId: challenge.connectionId,
            decisionId: created.receipt.decision.id,
            requestState: challenge.requestState,
            expiresAt,
        });
        return created;
    });
    if (!result) {
        return googleStopped(
            'Google paused this action. Haus could not open a new Decision. Check any pending review before proceeding.'
        );
    }
    for (const activity of result.activities) {
        publishCommittedAgentActivity(activity);
    }
    for (const event of result.events) {
        publishRealtime(event);
    }
    await postCommitWork.wakeAgents(agentDelivery, result.wakes);
    return googleStopped(
        'Google paused this action. A Decision is in the account owner’s Inbox. After they choose Allow once, repeat the same tool call with exactly the same arguments. A change needs new approval.'
    );
}

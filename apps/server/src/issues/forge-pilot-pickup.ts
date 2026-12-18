import { type AgentIssueAssignment, issuePriorities } from '@haus/api';
import { and, asc, eq, isNotNull, isNull, notExists, or, sql } from 'drizzle-orm';
import { inboxWork } from '../agent-delivery/inbox-work.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentDeliveryTable,
    agentInboxTable,
    agentsTable,
    chatsTable,
    issueWaitsTable,
    issuesTable,
    issueTaskLinksTable,
    taskKeysTable,
    tasksTable,
} from '../postgres/schema.ts';
import { lockServerRow } from '../servers/server-lock.ts';
import { forgePilotAgentId, forgePilotScope } from './forge-pilot-config.ts';

export const forgePickupPrefix = 'forge-pickup:';

export function forgePickupKey(issueId: string, assignmentVersion?: number) {
    return `${forgePickupPrefix}${issueId}${assignmentVersion === undefined ? '' : `:${assignmentVersion}`}`;
}

export async function queueForgeIdlePickup(db: HausDatabase) {
    const scope = forgePilotScope();
    if (!scope) {
        return null;
    }
    return await db.transaction(async (tx) => {
        const [agent] = await tx
            .select({ serverId: agentsTable.serverId })
            .from(agentsTable)
            .where(
                and(
                    eq(agentsTable.id, forgePilotAgentId),
                    eq(agentsTable.kind, 'captain'),
                    isNull(agentsTable.retiredAt)
                )
            )
            .limit(1);
        if (!agent) {
            return null;
        }
        await lockServerRow(tx, agent.serverId);
        if (!(await stillEligible(tx, agent.serverId))) {
            return null;
        }
        const [candidate] = await listCandidates(tx, agent.serverId, scope.issueId);
        if (!candidate?.channelName) {
            return null;
        }
        const pickup: AgentIssueAssignment = {
            by: null,
            byAgent: false,
            code: candidate.code,
            id: forgePickupKey(candidate.issueId, candidate.assignmentVersion),
            issueId: candidate.issueId,
            pickup: {
                channelId: candidate.projectId,
                channelName: candidate.channelName,
            },
            priority: candidate.priority,
            state: candidate.state,
            title: candidate.title,
        };
        await inboxWork.enqueue(tx, {
            agentId: forgePilotAgentId,
            chatId: null,
            content: JSON.stringify(pickup),
            dedupeKey: pickup.id,
            mentioned: true,
            serverId: candidate.serverId,
            source: 'issue_assignment',
        });
        return { agentId: forgePilotAgentId, serverId: candidate.serverId };
    });
}

async function listCandidates(tx: HausDatabase, serverId: string, issueId: string | null) {
    const assignmentVersion = sql<number>`coalesce((
        select cast(assignment_event.change ->> 'assignmentVersion' as integer)
        from issue_events assignment_event
        where assignment_event.server_id = ${issuesTable.serverId}
            and assignment_event.issue_id = ${issuesTable.id}
            and assignment_event.kind = 'assignee_changed'
            and assignment_event.change -> 'to' ->> 'kind' = 'captain'
            and assignment_event.change -> 'to' ->> 'agentId' = ${forgePilotAgentId}
        order by assignment_event.created_at desc, assignment_event.id desc
        limit 1
    ), 1)`;
    const priorityOrder = sql<number>`case ${issuesTable.priority}
        ${sql.join(
            issuePriorities.map((priority, index) => sql`when ${priority} then ${index}`),
            sql` `
        )}
        else ${issuePriorities.length} end`;
    return await tx
        .select({
            channelName: chatsTable.name,
            code: sql<string>`${taskKeysTable.key} || '-' || ${issuesTable.number}`,
            issueId: issuesTable.id,
            priority: issuesTable.priority,
            projectId: issuesTable.projectId,
            serverId: issuesTable.serverId,
            state: issuesTable.state,
            title: issuesTable.title,
            assignmentVersion,
        })
        .from(issuesTable)
        .innerJoin(
            taskKeysTable,
            and(
                eq(taskKeysTable.serverId, issuesTable.serverId),
                eq(taskKeysTable.id, issuesTable.keyId)
            )
        )
        .innerJoin(
            chatsTable,
            and(
                eq(chatsTable.serverId, issuesTable.serverId),
                eq(chatsTable.id, issuesTable.projectId),
                eq(chatsTable.kind, 'channel')
            )
        )
        .leftJoin(
            issueWaitsTable,
            and(
                eq(issueWaitsTable.serverId, issuesTable.serverId),
                eq(issueWaitsTable.issueId, issuesTable.id)
            )
        )
        .where(
            and(
                eq(issuesTable.serverId, serverId),
                eq(issuesTable.assigneeAgentId, forgePilotAgentId),
                issueId ? eq(issuesTable.id, issueId) : undefined,
                isNull(issuesTable.parentId),
                eq(issuesTable.state, 'todo'),
                isNull(issuesTable.assigneeTaskId),
                isNull(issuesTable.assigneeUserId),
                isNull(issueWaitsTable.issueId),
                isNull(chatsTable.deletedAt),
                isNotNull(chatsTable.name),
                isNull(chatsTable.archivedAt),
                notExists(
                    tx
                        .select({ id: agentInboxTable.id })
                        .from(agentInboxTable)
                        .where(
                            and(
                                eq(agentInboxTable.serverId, issuesTable.serverId),
                                eq(agentInboxTable.agentId, forgePilotAgentId),
                                eq(
                                    agentInboxTable.dedupeKey,
                                    sql`${forgePickupPrefix} || ${issuesTable.id} || ':' || ${assignmentVersion}`
                                )
                            )
                        )
                ),
                notExists(
                    tx
                        .select({ taskId: issueTaskLinksTable.taskId })
                        .from(issueTaskLinksTable)
                        .innerJoin(
                            tasksTable,
                            and(
                                eq(tasksTable.serverId, issueTaskLinksTable.serverId),
                                eq(tasksTable.id, issueTaskLinksTable.taskId)
                            )
                        )
                        .where(
                            and(
                                eq(issueTaskLinksTable.serverId, issuesTable.serverId),
                                or(
                                    eq(issueTaskLinksTable.issueId, issuesTable.id),
                                    eq(tasksTable.createdByAgentId, forgePilotAgentId)
                                ),
                                isNull(tasksTable.archivedAt)
                            )
                        )
                )
            )
        )
        .orderBy(asc(priorityOrder), asc(issuesTable.createdAt), asc(issuesTable.id))
        .limit(1);
}

async function stillEligible(tx: HausDatabase, serverId: string) {
    const [delivery] = await tx
        .select({
            activeRunId: agentDeliveryTable.activeRunId,
            stopped: agentDeliveryTable.stopped,
            pausedAt: agentDeliveryTable.pausedAt,
        })
        .from(agentDeliveryTable)
        .where(
            and(
                eq(agentDeliveryTable.serverId, serverId),
                eq(agentDeliveryTable.agentId, forgePilotAgentId)
            )
        )
        .limit(1);
    if (!delivery || delivery.activeRunId || delivery.stopped || delivery.pausedAt) {
        return false;
    }
    const [queued] = await tx
        .select({ id: agentInboxTable.id })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, serverId),
                eq(agentInboxTable.agentId, forgePilotAgentId),
                eq(agentInboxTable.state, 'queued')
            )
        )
        .limit(1);
    return !queued;
}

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

export const idlePickupPrefix = 'forge-pickup:';

export function idlePickupKey(issueId: string, assignmentVersion?: number) {
    return `${idlePickupPrefix}${issueId}${assignmentVersion === undefined ? '' : `:${assignmentVersion}`}`;
}

export async function enqueueIdlePickup(tx: HausDatabase, agentId: string) {
    const [candidate] = await listIdleCandidates(tx, agentId);
    if (!candidate?.channelName) {
        return null;
    }
    const pickup: AgentIssueAssignment = {
        by: null,
        byAgent: false,
        code: candidate.code,
        id: idlePickupKey(candidate.issueId, candidate.assignmentVersion),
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
        agentId,
        chatId: null,
        content: JSON.stringify(pickup),
        dedupeKey: pickup.id,
        mentioned: true,
        serverId: candidate.serverId,
        source: 'issue_assignment',
    });
    return { agentId, serverId: candidate.serverId };
}

export async function listIdleCandidates(tx: HausDatabase, agentId?: string) {
    const assignmentVersion = sql<number>`coalesce((
        select cast(assignment_event.change ->> 'assignmentVersion' as integer)
        from issue_events assignment_event
        where assignment_event.server_id = ${issuesTable.serverId}
            and assignment_event.issue_id = ${issuesTable.id}
            and assignment_event.kind = 'assignee_changed'
            and assignment_event.change -> 'to' ->> 'kind' = 'captain'
            and assignment_event.change -> 'to' ->> 'agentId' = ${agentsTable.id}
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
        .selectDistinctOn([issuesTable.assigneeAgentId], {
            agentId: agentsTable.id,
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
            agentsTable,
            and(
                eq(agentsTable.serverId, issuesTable.serverId),
                eq(agentsTable.id, issuesTable.assigneeAgentId),
                eq(agentsTable.kind, 'captain'),
                eq(agentsTable.proactiveWork, true),
                isNull(agentsTable.retiredAt)
            )
        )
        .innerJoin(
            agentDeliveryTable,
            and(
                eq(agentDeliveryTable.serverId, issuesTable.serverId),
                eq(agentDeliveryTable.agentId, agentsTable.id),
                eq(agentDeliveryTable.stopped, false),
                isNull(agentDeliveryTable.activeRunId),
                isNull(agentDeliveryTable.pausedAt)
            )
        )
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
                agentId ? eq(agentsTable.id, agentId) : undefined,
                notExists(
                    tx
                        .select({ id: agentInboxTable.id })
                        .from(agentInboxTable)
                        .where(
                            and(
                                eq(agentInboxTable.agentId, agentsTable.id),
                                eq(agentInboxTable.serverId, issuesTable.serverId),
                                eq(agentInboxTable.state, 'queued')
                            )
                        )
                ),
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
                                eq(agentInboxTable.agentId, agentsTable.id),
                                eq(
                                    agentInboxTable.dedupeKey,
                                    sql`${idlePickupPrefix} || ${issuesTable.id} || ':' || ${assignmentVersion}`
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
                                    eq(tasksTable.createdByAgentId, agentsTable.id)
                                ),
                                isNull(tasksTable.archivedAt)
                            )
                        )
                )
            )
        )
        .orderBy(
            asc(issuesTable.assigneeAgentId),
            asc(priorityOrder),
            asc(issuesTable.createdAt),
            asc(issuesTable.id)
        );
}

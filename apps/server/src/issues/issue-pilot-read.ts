import type { Issue, IssueEvent, IssuePilot } from '@haus/api';
import { and, asc, desc, eq, gte, inArray, isNotNull } from 'drizzle-orm';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentInboxTable,
    decisionsTable,
    issueTaskLinksTable,
    issueWaitsTable,
    tasksTable,
} from '../postgres/schema.ts';
import { forgePilotAgentId, forgePilotEnabled, isForgePilotAgent } from './forge-pilot-config.ts';
import { forgePickupKey } from './forge-pilot-pickup.ts';
import { actorFromColumns } from './issue-actor.ts';

type Reader = Pick<HausDatabase, 'select'>;

export async function readIssuePilot(
    db: Reader,
    issue: Issue,
    events: readonly IssueEvent[],
    viewerUserId: string | null = null
) {
    if (!forgePilotEnabled(issue.id)) {
        return null;
    }
    const assignment = assignmentForForge(issue, events);
    if (!assignment) {
        if (issue.assignee?.kind !== 'task') {
            return null;
        }
        const waiting = await readIssueWait(db, issue, viewerUserId);
        return waiting?.owner.kind === 'task' && waiting.owner.taskId === issue.assignee.taskId
            ? ({
                  assignment: { assignedTo: issue.assignee, seenAt: null },
                  waiting,
                  task: null,
              } satisfies IssuePilot)
            : null;
    }
    const [seen, task, wait] = await Promise.all([
        readAssignmentSeenAt(db, issue.serverId, issue.id, assignment.version),
        readStartedTask(db, issue, assignment.assignedAt),
        readIssueWait(db, issue, viewerUserId),
    ]);
    return {
        assignment: {
            assignedTo: assignment.assignedTo,
            seenAt: seen?.toISOString() ?? null,
        },
        task,
        waiting: wait,
    } satisfies IssuePilot;
}

function assignmentForForge(issue: Issue, events: readonly IssueEvent[]) {
    const assignments = events.filter((entry) => entry.change.kind === 'assignee_changed');
    const current = issue.assignee;
    const assignedTo =
        current?.kind === 'task' ? captainBeforeTask(assignments.pop(), current.taskId) : current;
    if (assignedTo?.kind !== 'captain' || !isForgePilotAgent(assignedTo.agentId)) {
        return null;
    }
    const event = assignments.at(-1);
    if (!event) {
        return { assignedAt: null, assignedTo, version: null };
    }
    const change = event.change;
    if (
        change.kind !== 'assignee_changed' ||
        change.to?.kind !== 'captain' ||
        change.to.agentId !== assignedTo.agentId
    ) {
        return null;
    }
    return { assignedAt: event.createdAt, assignedTo, version: change.assignmentVersion ?? null };
}

function captainBeforeTask(event: IssueEvent | undefined, taskId: string) {
    const handoff = event?.change;
    return handoff?.kind === 'assignee_changed' &&
        handoff.to?.kind === 'task' &&
        handoff.to.taskId === taskId
        ? handoff.from
        : null;
}

async function readAssignmentSeenAt(
    db: Reader,
    serverId: string,
    issueId: string,
    assignmentVersion: number | null
) {
    const keys = [forgePickupKey(issueId, assignmentVersion ?? 1)];
    if (assignmentVersion !== null) {
        keys.push(`issue-assign:${issueId}:${assignmentVersion}`);
    }
    const [row] = await db
        .select({ seenAt: agentInboxTable.seenAt })
        .from(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, serverId),
                eq(agentInboxTable.agentId, forgePilotAgentId),
                eq(agentInboxTable.source, 'issue_assignment'),
                isNotNull(agentInboxTable.seenAt),
                inArray(agentInboxTable.dedupeKey, keys)
            )
        )
        .orderBy(asc(agentInboxTable.seenAt))
        .limit(1);
    return row?.seenAt ?? null;
}

async function readStartedTask(db: Reader, issue: Issue, assignedAt: string | null) {
    const taskId = issue.assignee?.kind === 'task' ? issue.assignee.taskId : null;
    if (!taskId || !assignedAt) {
        return null;
    }
    const [row] = await db
        .select({
            id: tasksTable.id,
            shortId: tasksTable.shortId,
            startedAt: tasksTable.createdAt,
            title: tasksTable.title,
        })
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
                eq(issueTaskLinksTable.serverId, issue.serverId),
                eq(issueTaskLinksTable.issueId, issue.id),
                eq(tasksTable.createdByAgentId, forgePilotAgentId),
                gte(tasksTable.createdAt, new Date(assignedAt)),
                eq(tasksTable.id, taskId)
            )
        )
        .orderBy(desc(issueTaskLinksTable.linkedAt), desc(tasksTable.createdAt))
        .limit(1);
    return row
        ? {
              id: row.id,
              shortId: row.shortId,
              startedAt: row.startedAt.toISOString(),
              title: row.title,
          }
        : null;
}

async function readIssueWait(db: Reader, issue: Issue, viewerUserId: string | null) {
    const [row] = await db
        .select()
        .from(issueWaitsTable)
        .where(
            and(eq(issueWaitsTable.serverId, issue.serverId), eq(issueWaitsTable.issueId, issue.id))
        )
        .limit(1);
    if (!row) {
        return null;
    }
    const owner = actorFromColumns({
        agentId: row.ownerAgentId,
        taskId: row.ownerTaskId,
        userId: row.ownerUserId,
    });
    if (!owner) {
        throw new Error(`Issue wait ${issue.id} has no owner.`);
    }
    const decisionId = await visibleOpenDecisionId(
        db,
        issue.serverId,
        row.decisionId,
        viewerUserId
    );
    return {
        decisionId,
        nextCheckAt: row.nextCheckAt.toISOString(),
        owner,
        reason: row.reason,
        updatedAt: row.updatedAt.toISOString(),
    } satisfies NonNullable<IssuePilot['waiting']>;
}

async function visibleOpenDecisionId(
    db: Reader,
    serverId: string,
    decisionId: string | null,
    viewerUserId: string | null
) {
    if (!(decisionId && viewerUserId)) {
        return null;
    }
    const [decision] = await db
        .select({ addresseeUserId: decisionsTable.addresseeUserId, status: decisionsTable.status })
        .from(decisionsTable)
        .where(and(eq(decisionsTable.serverId, serverId), eq(decisionsTable.id, decisionId)))
        .limit(1);
    return decision?.status === 'open' && decision.addresseeUserId === viewerUserId
        ? decisionId
        : null;
}

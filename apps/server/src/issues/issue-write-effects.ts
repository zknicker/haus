import {
    type Issue,
    type IssueActor,
    issueAssignmentNotifiedUserId,
    issueCommentNotifiedUserIds,
    sameIssueActor,
} from '@haus/api';
import { and, eq, isNotNull } from 'drizzle-orm';
import { issueSubscriptionsTable } from '../postgres/schema.ts';
import type { PreparedRealtimeEvent } from '../realtime/topic.ts';
import { issueNotifiedTopic } from '../realtime/topics.ts';
import type { RecordedIssueEvent } from './issue-events.ts';
import { queueIssueWakes, retireIssueAssignments } from './issue-inbox.ts';
import { readAgentSubscribers } from './issue-subscriptions.ts';
import { deriveSubscriberWakes, type IssueWake } from './issue-wakes.ts';
import type { IssueTx } from './issue-write.ts';

export async function settleIssueWrite(
    tx: IssueTx,
    input: {
        actor: IssueActor | null;
        before: Pick<Issue, 'assignee'> | null;
        events: PreparedRealtimeEvent[];
        issue: Issue;
        recorded: readonly RecordedIssueEvent[];
        wakes: IssueWake[];
    }
) {
    const { actor, before, issue } = input;
    const stateEventIds = input.recorded
        .filter((event) => event.change.kind === 'state_changed')
        .map((event) => event.id);
    const reassigned = before === null || !sameIssueActor(before.assignee, issue.assignee);
    const parked = issue.state.id === 'backlog' || issue.state.type === 'closed';
    if (before !== null && (reassigned || parked)) {
        await retireIssueAssignments(tx, { issueId: issue.id, serverId: issue.serverId });
    }
    const notified = reassigned
        ? issueAssignmentNotifiedUserId({ actor, assignee: issue.assignee })
        : null;
    return {
        agentWakes: await queueIssueWakes(tx, {
            actor,
            serverId: issue.serverId,
            wakes: await withSubscribers(tx, issue, input.wakes, stateEventIds),
        }),
        events: [
            ...input.events,
            ...(notified ? [notification(issue, actor, notified, null)] : []),
        ],
    };
}

export async function settleIssueComment(
    tx: IssueTx,
    input: { actor: IssueActor; commentId: string; issue: Issue; wakes: IssueWake[] }
) {
    const { actor, issue } = input;
    const subscribers = await tx
        .select({ userId: issueSubscriptionsTable.userId })
        .from(issueSubscriptionsTable)
        .where(
            and(
                eq(issueSubscriptionsTable.serverId, issue.serverId),
                eq(issueSubscriptionsTable.issueId, issue.id),
                isNotNull(issueSubscriptionsTable.userId)
            )
        );
    const notified = issueCommentNotifiedUserIds({
        author: actor,
        subscriberUserIds: subscribers.flatMap((row) => (row.userId ? [row.userId] : [])),
    });
    return {
        agentWakes: await queueIssueWakes(tx, {
            actor,
            serverId: issue.serverId,
            wakes: await withSubscribers(tx, issue, input.wakes, [input.commentId]),
        }),
        events: notified.map((userId) => notification(issue, actor, userId, input.commentId)),
    };
}

async function withSubscribers(
    tx: IssueTx,
    issue: Issue,
    wakes: IssueWake[],
    eventIds: readonly string[]
) {
    if (eventIds.length === 0) {
        return wakes;
    }
    const subscribers = await readAgentSubscribers(tx, issue.serverId, issue.id);
    return [
        ...wakes,
        ...deriveSubscriberWakes({ covered: wakes, eventIds, issueId: issue.id, subscribers }),
    ];
}

function notification(
    issue: Issue,
    actor: IssueActor | null,
    userId: string,
    commentId: string | null
) {
    return issueNotifiedTopic.prepare(
        {
            actor,
            commentId,
            issueId: issue.id,
            kind: commentId ? 'commented' : 'assigned',
            serverId: issue.serverId,
            userId,
            version: issue.version,
        },
        { audienceUserId: userId }
    );
}

import { type Issue, type IssueActor, sameIssueActor } from '@haus/api';
import type { RecordedIssueEvent } from './issue-events.ts';

export type IssueWakeRecipient =
    | { agentId: string; kind: 'captain' }
    | { kind: 'task'; taskId: string };

export interface IssueWake {
    identity: string;
    issueId: string;
    kind: 'issue_assignment' | 'issue_event';
    mentioned?: true;
    recipient: IssueWakeRecipient;
}

type IssueFacts = Pick<Issue, 'assignee' | 'state'>;

export function issueWakeRecipient(assignee: IssueActor | null) {
    if (assignee?.kind === 'captain') {
        return { agentId: assignee.agentId, kind: 'captain' } satisfies IssueWakeRecipient;
    }
    if (assignee?.kind === 'task') {
        return { kind: 'task', taskId: assignee.taskId } satisfies IssueWakeRecipient;
    }
    return null;
}

export function deriveIssueWrite(input: {
    actor: IssueActor;
    after: Issue;
    before: IssueFacts | null;
    events: readonly RecordedIssueEvent[];
}) {
    const { actor, after, before } = input;
    const recipient = wakeable(actor, after.assignee);
    if (!recipient || after.state.id === 'backlog') {
        return [] satisfies IssueWake[];
    }
    const assigned = before === null || !sameIssueActor(before.assignee, after.assignee);
    const leftBacklog = before?.state.id === 'backlog';
    if (assigned || leftBacklog) {
        if (after.state.type === 'closed') {
            return [] satisfies IssueWake[];
        }
        return [
            {
                identity: `issue-assign:${after.id}:${after.version}`,
                issueId: after.id,
                kind: 'issue_assignment',
                recipient,
            },
        ] satisfies IssueWake[];
    }
    return input.events
        .filter((event) => event.change.kind === 'state_changed')
        .map((event) => issueEvent(after.id, event.id, recipient));
}

export function deriveIssueComment(input: {
    actor: IssueActor;
    commentId: string;
    issue: IssueFacts & Pick<Issue, 'id'>;
    mentioned?: readonly string[];
}) {
    const { actor, issue, commentId, mentioned = [] } = input;
    const recipient = wakeable(actor, issue.assignee);
    const wakes: IssueWake[] = mentioned
        .filter((agentId) => actor.kind !== 'captain' || agentId !== actor.agentId)
        .map((agentId) => ({
            ...issueEvent(issue.id, commentId, { kind: 'captain', agentId }),
            mentioned: true,
        }));
    if (recipient && !(recipient.kind === 'captain' && mentioned.includes(recipient.agentId))) {
        wakes.push(issueEvent(issue.id, commentId, recipient));
    }
    return wakes;
}

export function deriveSubIssuesClosed(input: {
    actor: IssueActor;
    eventId: string;
    parent: IssueFacts & Pick<Issue, 'closedSubIssueCount' | 'id' | 'subIssueCount'>;
}) {
    const { parent } = input;
    if (parent.subIssueCount === 0 || parent.closedSubIssueCount < parent.subIssueCount) {
        return [] satisfies IssueWake[];
    }
    const recipient = wakeable(input.actor, parent.assignee);
    return recipient ? [issueEvent(parent.id, input.eventId, recipient)] : [];
}

export function deriveSubscriberWakes(input: {
    covered: readonly IssueWake[];
    eventIds: readonly string[];
    issueId: string;
    subscribers: readonly IssueWakeRecipient[];
}) {
    const { issueId } = input;
    const covered = input.covered.filter((wake) => wake.issueId === issueId);
    const subscribers = input.subscribers.filter(
        (subscriber) => !covered.some((wake) => sameRecipient(wake.recipient, subscriber))
    );
    return input.eventIds.flatMap((eventId) =>
        subscribers.map((subscriber) => issueEvent(issueId, eventId, subscriber))
    );
}

function sameRecipient(left: IssueWakeRecipient, right: IssueWakeRecipient) {
    if (left.kind === 'captain' && right.kind === 'captain') {
        return left.agentId === right.agentId;
    }
    return left.kind === 'task' && right.kind === 'task' && left.taskId === right.taskId;
}

function wakeable(actor: IssueActor, assignee: IssueActor | null) {
    return sameIssueActor(actor, assignee) ? null : issueWakeRecipient(assignee);
}

function issueEvent(issueId: string, eventId: string, recipient: IssueWakeRecipient) {
    return {
        identity: `issue-event:${issueId}:${eventId}`,
        issueId,
        kind: 'issue_event',
        recipient,
    } satisfies IssueWake;
}

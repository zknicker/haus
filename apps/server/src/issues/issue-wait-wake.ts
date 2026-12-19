import { type AgentIssueEvent, sameIssueActor, type IssueActor } from '@haus/api';
import { inboxWork } from '../agent-delivery/inbox-work.ts';
import {
    actorLabel,
    isTaskAgent,
    recipientAgent,
    taskCaptain,
    type IssueAgentWake,
} from './issue-inbox.ts';
import { readIssue } from './issue-read.ts';
import { issueWaitWakePrefix } from './issue-wait-reminders.ts';
import type { IssueTx } from './issue-write.ts';

export async function queueIssueWaitWake(
    tx: IssueTx,
    input: {
        actor: IssueActor;
        dependencyCode: string;
        dependencyIssueId: string;
        dependencyVersion: number;
        issue: Awaited<ReturnType<typeof readIssue>>;
        owner: IssueActor;
        serverId: string;
    }
) {
    if (sameIssueActor(input.actor, input.owner)) {
        return [];
    }
    const recipient = recipientOf(input.owner);
    if (!recipient) {
        return [];
    }
    const agentId = await recipientAgent(tx, input.serverId, recipient);
    const crewCaptainId =
        input.actor.kind === 'task'
            ? await taskCaptain(tx, input.serverId, input.actor.taskId)
            : null;
    if (
        !agentId ||
        agentId === crewCaptainId ||
        (input.actor.kind === 'captain' && input.actor.agentId === agentId) ||
        (input.actor.kind === 'task' && (await isTaskAgent(tx, input.actor.taskId, agentId)))
    ) {
        return [];
    }
    const identity = `${issueWaitWakePrefix}${input.issue.id}:${input.dependencyIssueId}:${input.dependencyVersion}`;
    const attention: AgentIssueEvent = {
        by: await actorLabel(tx, input.serverId, input.actor),
        byAgent: input.actor.kind === 'captain' || input.actor.kind === 'task',
        change: { dependency: input.dependencyCode, kind: 'dependency_resolved' },
        code: input.issue.code,
        id: identity,
        issueId: input.issue.id,
        title: input.issue.title,
    };
    await inboxWork.enqueue(tx, {
        agentId,
        chatId: null,
        content: JSON.stringify(attention),
        dedupeKey: identity,
        mentioned: true,
        serverId: input.serverId,
        source: 'issue_event',
    });
    return [{ agentId, serverId: input.serverId } satisfies IssueAgentWake];
}

function recipientOf(owner: IssueActor) {
    if (owner.kind === 'captain') {
        return { agentId: owner.agentId, kind: 'captain' } as const;
    }
    return owner.kind === 'task' ? { kind: 'task' as const, taskId: owner.taskId } : null;
}

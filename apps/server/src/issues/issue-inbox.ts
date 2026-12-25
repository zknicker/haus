import {
    type AgentIssueAssignment,
    type AgentIssueEvent,
    type AgentIssueEventChange,
    agentIssueAssignmentSchema,
    agentIssueCommentExcerptMaxChars,
    agentIssueEventSchema,
    type IssueActor,
} from '@haus/api';
import { and, eq, isNull, like, or } from 'drizzle-orm';
import { targetForChat } from '../agent-api/message-view.ts';
import { inboxWork } from '../agent-delivery/inbox-work.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentInboxTable,
    agentsTable,
    issueCommentsTable,
    issueEventsTable,
    issuesTable,
    serverMembershipsTable,
    tasksTable,
} from '../postgres/schema.ts';
import { idlePickupPrefix } from './idle-issue-pickup.ts';
import { readIssue } from './issue-read.ts';
import type { IssueWake, IssueWakeRecipient } from './issue-wakes.ts';
import type { IssueTx } from './issue-write.ts';

export interface IssueAgentWake {
    agentId: string;
    serverId: string;
}

export async function queueIssueWakes(
    tx: IssueTx,
    input: { actor: IssueActor | null; serverId: string; wakes: readonly IssueWake[] }
) {
    const { serverId } = input;
    const queued: IssueAgentWake[] = [];
    const queuedKeys = new Set<string>();
    const by = await actorLabel(tx, serverId, input.actor);
    const byAgent = input.actor?.kind === 'captain' || input.actor?.kind === 'task';
    const crewCaptainId =
        input.actor?.kind === 'task' ? await taskCaptain(tx, serverId, input.actor.taskId) : null;
    for (const wake of input.wakes) {
        const agentId = await recipientAgent(tx, serverId, wake.recipient);
        if (
            !agentId ||
            queuedKeys.has(`${agentId} ${wake.identity}`) ||
            agentId === crewCaptainId ||
            (input.actor?.kind === 'captain' && input.actor.agentId === agentId) ||
            (input.actor?.kind === 'task' && (await isTaskAgent(tx, input.actor.taskId, agentId)))
        ) {
            continue;
        }
        const issue = await readIssue(tx, serverId, wake.issueId);
        const base = {
            by,
            byAgent,
            code: issue.code,
            id: wake.identity,
            issueId: issue.id,
            title: issue.title,
        };
        const attention =
            wake.kind === 'issue_assignment'
                ? ({
                      ...base,
                      canWait: true,
                      priority: issue.priority,
                      state: issue.state.id,
                  } satisfies AgentIssueAssignment)
                : ({
                      ...base,
                      ...(await readAskedIn(tx, { agentId, issueId: issue.id, serverId })),
                      change: await readEventChange(tx, serverId, wake),
                  } satisfies AgentIssueEvent);
        await inboxWork.enqueue(tx, {
            agentId,
            chatId: null,
            content: JSON.stringify(attention),
            dedupeKey: wake.identity,
            mentioned: true,
            serverId,
            source: wake.kind,
        });
        queuedKeys.add(`${agentId} ${wake.identity}`);
        queued.push({ agentId, serverId });
    }
    return [...new Map(queued.map((wake) => [wake.agentId, wake])).values()];
}

export async function retireIssueAssignments(
    tx: IssueTx,
    input: { issueId: string; serverId: string }
) {
    await tx
        .delete(agentInboxTable)
        .where(
            and(
                eq(agentInboxTable.serverId, input.serverId),
                eq(agentInboxTable.source, 'issue_assignment'),
                eq(agentInboxTable.state, 'queued'),
                isNull(agentInboxTable.runId),
                or(
                    like(
                        agentInboxTable.dedupeKey,
                        `${issueAssignmentKeyPrefix}${input.issueId}:%`
                    ),
                    like(agentInboxTable.dedupeKey, `${idlePickupPrefix}${input.issueId}:%`)
                )
            )
        );
}

export function decodeIssueAssignment(content: string) {
    return agentIssueAssignmentSchema.parse(JSON.parse(content));
}

export function decodeIssueEvent(content: string) {
    return agentIssueEventSchema.parse(JSON.parse(content));
}

export function issueItemByAgent(source: string, content: string) {
    return (
        source === 'issue_assignment' ? decodeIssueAssignment(content) : decodeIssueEvent(content)
    ).byAgent;
}

export function issueIdOfWakeKey(dedupeKey: string) {
    const [prefix, issueId] = dedupeKey.split(':');
    return (prefix === 'issue-assign' || prefix === 'issue-event') && issueId ? issueId : null;
}

export const issueAssignmentKeyPrefix = 'issue-assign:';

export async function recipientAgent(tx: IssueTx, serverId: string, recipient: IssueWakeRecipient) {
    if (recipient.kind === 'captain') {
        return (await activeAgent(tx, serverId, recipient.agentId)) ? recipient.agentId : null;
    }
    const [task] = await tx
        .select({ agentId: tasksTable.agentId })
        .from(tasksTable)
        .where(
            and(
                eq(tasksTable.serverId, serverId),
                eq(tasksTable.id, recipient.taskId),
                isNull(tasksTable.archivedAt)
            )
        )
        .limit(1);
    return task?.agentId && (await activeAgent(tx, serverId, task.agentId)) ? task.agentId : null;
}

export async function taskCaptain(tx: IssueTx, serverId: string, taskId: string) {
    const [task] = await tx
        .select({ captainId: tasksTable.captainId })
        .from(tasksTable)
        .where(and(eq(tasksTable.serverId, serverId), eq(tasksTable.id, taskId)))
        .limit(1);
    return task?.captainId ?? null;
}

export async function isTaskAgent(tx: IssueTx, taskId: string, agentId: string) {
    const [task] = await tx
        .select({ id: tasksTable.id })
        .from(tasksTable)
        .where(and(eq(tasksTable.id, taskId), eq(tasksTable.agentId, agentId)))
        .limit(1);
    return task !== undefined;
}

export async function activeAgent(tx: IssueTx, serverId: string, agentId: string) {
    const rows = await tx
        .select({ id: agentsTable.id })
        .from(agentsTable)
        .where(
            and(
                eq(agentsTable.serverId, serverId),
                eq(agentsTable.id, agentId),
                isNull(agentsTable.retiredAt)
            )
        )
        .limit(1);
    return rows.length > 0;
}

async function readAskedIn(
    tx: IssueTx,
    input: { agentId: string; issueId: string; serverId: string }
) {
    const [issue] = await tx
        .select({ chatId: issuesTable.originChatId, messageId: issuesTable.originMessageId })
        .from(issuesTable)
        .where(
            and(
                eq(issuesTable.serverId, input.serverId),
                eq(issuesTable.id, input.issueId),
                eq(issuesTable.creatorAgentId, input.agentId)
            )
        )
        .limit(1);
    if (!(issue?.chatId && issue.messageId)) {
        return {};
    }
    const target = await targetForChat(tx, input.serverId, issue.chatId);
    return { askedIn: { messageId: issue.messageId, target } };
}

async function readEventChange(tx: IssueTx, serverId: string, wake: IssueWake) {
    const eventId = wake.identity.split(':')[2] ?? '';
    const [comment] = await tx
        .select({ body: issueCommentsTable.body })
        .from(issueCommentsTable)
        .where(and(eq(issueCommentsTable.serverId, serverId), eq(issueCommentsTable.id, eventId)))
        .limit(1);
    if (comment) {
        const truncated = comment.body.length > agentIssueCommentExcerptMaxChars;
        return {
            body: comment.body.slice(0, agentIssueCommentExcerptMaxChars),
            commentId: eventId,
            kind: 'commented',
            ...(wake.mentioned ? { mentioned: true as const } : {}),
            truncated,
        } satisfies AgentIssueEventChange;
    }
    const [event] = await tx
        .select({ change: issueEventsTable.change, issueId: issueEventsTable.issueId })
        .from(issueEventsTable)
        .where(and(eq(issueEventsTable.serverId, serverId), eq(issueEventsTable.id, eventId)))
        .limit(1);
    if (event?.change.kind !== 'state_changed') {
        throw new Error(`Issue wake ${wake.identity} names no comment or state change.`);
    }
    if (event.issueId !== wake.issueId) {
        const parent = await readIssue(tx, serverId, wake.issueId);
        return {
            kind: 'sub_issues_closed',
            total: parent.subIssueCount,
        } satisfies AgentIssueEventChange;
    }
    return {
        from: event.change.from,
        kind: 'state_changed',
        to: event.change.to,
    } satisfies AgentIssueEventChange;
}

export async function actorLabel(
    tx: Pick<HausDatabase, 'select'>,
    serverId: string,
    actor: IssueActor | null
) {
    if (actor?.kind === 'user') {
        const [member] = await tx
            .select({ handle: serverMembershipsTable.handle })
            .from(serverMembershipsTable)
            .where(
                and(
                    eq(serverMembershipsTable.serverId, serverId),
                    eq(serverMembershipsTable.userId, actor.userId)
                )
            )
            .limit(1);
        return member?.handle ? `@${member.handle}` : null;
    }
    if (actor?.kind === 'captain') {
        const [agent] = await tx
            .select({ handle: agentsTable.handle })
            .from(agentsTable)
            .where(and(eq(agentsTable.serverId, serverId), eq(agentsTable.id, actor.agentId)))
            .limit(1);
        return agent ? `@${agent.handle}` : null;
    }
    if (actor?.kind === 'task') {
        const [task] = await tx
            .select({ shortId: tasksTable.shortId })
            .from(tasksTable)
            .where(and(eq(tasksTable.serverId, serverId), eq(tasksTable.id, actor.taskId)))
            .limit(1);
        return task ? `task:${task.shortId}` : null;
    }
    return null;
}

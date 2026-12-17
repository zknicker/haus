import { openIssueStates, type TaskCompleteInput } from '@haus/api';
import { and, eq, inArray, isNull, ne, or } from 'drizzle-orm';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import { deploymentFailed } from '../github/pull-deployments.ts';
import { updateIssue } from '../issues/issue-update.ts';
import type { IssueTx, IssueWriteResult } from '../issues/issue-write.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import {
    agentDeliveryTable,
    agentInboxTable,
    decisionsTable,
    issuesTable,
    remindersTable,
    taskPullRequestsTable as links,
    pullRequestReadingsTable as readings,
} from '../postgres/schema.ts';
import type { TaskActor } from './task-actor.ts';
import { archiveLockedTask, lockForArchive } from './task-archive.ts';
import { readTaskDescendants } from './task-descendants.ts';
import { TaskInvariantError } from './task-errors.ts';
import { type LockedTask, readTask } from './task-read.ts';

export async function completeTask(
    db: HausDatabase,
    actor: Extract<TaskActor, { kind: 'user' }>,
    delivery: AgentDelivery,
    input: TaskCompleteInput
) {
    return await db.transaction(async (tx) => {
        const task = await lockForArchive(tx, actor, input);
        const reason = await completionBlocker(tx, task);
        if (reason) {
            throw new TaskInvariantError(reason);
        }
        const assigned = await openAssignments(tx, task);
        const [issue] = assigned;
        if (
            assigned.length > 1 ||
            input.issue?.id !== issue?.id ||
            input.issue?.version !== issue?.version
        ) {
            throw new TaskInvariantError('Check the assigned Issues before completing this Task.');
        }
        if (issue && (await hasOpenChildren(tx, task.serverId, issue.id))) {
            throw new TaskInvariantError('Finish the open sub-issues first.');
        }
        const resolved = issue
            ? await updateIssue(tx, actor, {
                  issueId: issue.id,
                  expectedVersion: issue.version,
                  serverId: task.serverId,
                  expectAssignee: { kind: 'task', taskId: task.id },
                  patch: { state: 'done' },
              })
            : null;
        if (resolved) {
            await retireCompletionNotice(tx, task, resolved);
        }
        const archived = await archiveLockedTask(tx, actor, delivery, task);
        return {
            ...archived,
            events: [...(resolved?.events ?? []), ...archived.events],
            wakes: [...(resolved?.agentWakes ?? []), ...archived.wakes],
        };
    });
}

export async function openAssignments(tx: IssueTx, task: LockedTask) {
    return await tx
        .select({ id: issuesTable.id, version: issuesTable.version })
        .from(issuesTable)
        .where(
            and(
                eq(issuesTable.serverId, task.serverId),
                eq(issuesTable.assigneeTaskId, task.id),
                inArray(issuesTable.state, [...openIssueStates])
            )
        )
        .limit(2);
}

export async function hasOpenChildren(tx: IssueTx, serverId: string, issueId: string) {
    const [child] = await tx
        .select({ id: issuesTable.id })
        .from(issuesTable)
        .where(
            and(
                eq(issuesTable.serverId, serverId),
                eq(issuesTable.parentId, issueId),
                inArray(issuesTable.state, [...openIssueStates])
            )
        )
        .limit(1);
    return Boolean(child);
}

export async function completionBlocker(tx: IssueTx, task: LockedTask) {
    const { serverId, chatId } = task;
    if (task.archivedAt || !chatId) {
        return 'Only active Tasks can be completed.';
    }
    if ((await readTask(tx, serverId, task.id)).activity !== 'idle') {
        return 'Wait for the Task to become idle or resolve its failure first.';
    }
    if (task.agentId) {
        const [delivery] = await tx
            .select()
            .from(agentDeliveryTable)
            .where(eq(agentDeliveryTable.agentId, task.agentId))
            .for('update');
        if (delivery?.activeRunId || delivery?.consecutiveFailures) {
            return 'Check the last run before completing this Task.';
        }
        const [queued] = await tx
            .select({ agentId: agentInboxTable.agentId })
            .from(agentInboxTable)
            .where(
                and(eq(agentInboxTable.agentId, task.agentId), eq(agentInboxTable.state, 'queued'))
            )
            .limit(1);
        if (queued) {
            return 'Wait for queued work to finish first.';
        }
    }
    if ((await readTaskDescendants(tx, task)).length) {
        return 'Finish the active subtasks first.';
    }
    const [decision] = await tx
        .select({ id: decisionsTable.id })
        .from(decisionsTable)
        .where(
            and(
                eq(decisionsTable.serverId, serverId),
                eq(decisionsTable.chatId, chatId),
                eq(decisionsTable.status, 'open')
            )
        )
        .limit(1);
    if (decision) {
        return 'Resolve open Decisions first.';
    }
    const [reminder] = await tx
        .select({ id: remindersTable.id })
        .from(remindersTable)
        .where(
            and(
                eq(remindersTable.serverId, serverId),
                eq(remindersTable.anchorChatId, chatId),
                eq(remindersTable.status, 'scheduled')
            )
        )
        .limit(1);
    if (reminder) {
        return 'Check the scheduled reminders first.';
    }
    const [pull] = await tx
        .select({ number: links.number })
        .from(links)
        .leftJoin(
            readings,
            and(
                eq(readings.serverId, links.serverId),
                eq(readings.repository, links.repository),
                eq(readings.number, links.number)
            )
        )
        .where(
            and(
                eq(links.serverId, serverId),
                eq(links.taskId, task.id),
                or(
                    isNull(readings.state),
                    ne(readings.state, 'merged'),
                    deploymentFailed,
                    inArray(readings.checks, ['pending', 'failing'])
                )
            )
        )
        .limit(1);
    if (pull) {
        return 'Check PR #' + pull.number + ' and its deployment before completing this Task.';
    }
    return null;
}

export async function retireCompletionNotice(
    tx: IssueTx,
    task: LockedTask,
    result: IssueWriteResult
) {
    if (!task.agentId) {
        return;
    }
    const notice = result.wakes.find(
        (wake) =>
            wake.kind === 'issue_event' &&
            wake.issueId === result.issue.id &&
            wake.recipient.kind === 'task' &&
            wake.recipient.taskId === task.id
    );
    if (notice) {
        await tx
            .delete(agentInboxTable)
            .where(
                and(
                    eq(agentInboxTable.serverId, task.serverId),
                    eq(agentInboxTable.agentId, task.agentId),
                    eq(agentInboxTable.dedupeKey, notice.identity),
                    eq(agentInboxTable.state, 'queued'),
                    isNull(agentInboxTable.runId)
                )
            );
    }
}

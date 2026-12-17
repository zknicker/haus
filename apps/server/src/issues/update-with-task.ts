import type { IssueActor, IssueUpdateInput } from '@haus/api';
import type { AgentDelivery } from '../agent-delivery/delivery.ts';
import type { HausDatabase } from '../postgres/connection.ts';
import { archiveLockedTask } from '../tasks/task-archive.ts';
import {
    completionBlocker,
    hasOpenChildren,
    openAssignments,
    retireCompletionNotice,
} from '../tasks/task-completion.ts';
import { lockTask, type LockedTask } from '../tasks/task-read.ts';
import { announceTaskSessions, type TaskSessionWire } from '../tasks/task-session.ts';
import { updateIssue } from './issue-update.ts';
import type { IssueWriteGuard } from './issue-write.ts';

export async function updateWithTask(
    db: HausDatabase,
    delivery: AgentDelivery,
    wire: TaskSessionWire,
    actor: IssueActor,
    input: IssueUpdateInput,
    guard?: IssueWriteGuard
) {
    if (input.patch.state !== 'done' || actor.kind === 'task') {
        return await updateIssue(db, actor, input, guard);
    }
    const { result, archive } = await db.transaction(async (tx) => {
        const eligible: LockedTask[] = [];
        const result = await updateIssue(tx, actor, input, async (inner, before) => {
            await guard?.(inner, before);
            if (before.state.type !== 'open' || before.assignee?.kind !== 'task') {
                return;
            }
            const task = await lockTask(inner, input.serverId, before.assignee.taskId);
            if (
                (actor.kind === 'captain' && actor.agentId !== task.captainId) ||
                (await completionBlocker(inner, task))
            ) {
                return;
            }
            eligible.push(task);
        });
        const [task] = eligible;
        const { issue } = result;
        if (
            !task ||
            issue.assignee?.kind !== 'task' ||
            issue.assignee.taskId !== task.id ||
            (await openAssignments(tx, task)).length ||
            (await hasOpenChildren(tx, input.serverId, issue.id))
        ) {
            return { result };
        }
        await retireCompletionNotice(tx, task, result);
        const by =
            actor.kind === 'user' ? actor : { kind: 'agent' as const, agentId: actor.agentId };
        const archive = await archiveLockedTask(tx, by, delivery, task);
        return { result, archive };
    });
    if (!archive) {
        return result;
    }
    announceTaskSessions(wire, archive.sessions);
    return {
        ...result,
        events: [...result.events, ...archive.events],
        agentWakes: [...result.agentWakes, ...archive.wakes],
    };
}

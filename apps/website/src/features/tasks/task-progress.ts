import type { TaskListItem } from '@haus/api';
import { taskActivityLabel } from './task-activity.tsx';

type TaskFacts = Pick<TaskListItem, 'activity' | 'pullStatuses'>;
type TaskPull = NonNullable<TaskListItem['pullStatuses']>[number];

export function taskProgress(task: TaskFacts) {
    const pull = taskPullRequest(task);
    const detail = [
        task.activity === 'failed' ? 'Run failed' : null,
        task.activity === 'waiting' ? 'Computer offline' : null,
        pull ? `PR #${pull.number} · ${pullLabel(pull)}` : null,
    ]
        .filter(Boolean)
        .join(' · ');
    if (task.activity === 'failed' || livePulls(task).some(needsAttention)) {
        return { group: 'attention', detail } as const;
    }
    if (isReadyToReview(task)) {
        return { group: 'ready', detail } as const;
    }
    return { group: task.activity, detail } as const;
}

export type TaskMark = TaskListItem['activity'] | 'attention' | 'pull' | 'ready';

export function taskMark(task: TaskFacts) {
    const { detail, group } = taskProgress(task);
    const settled = group === 'attention' || group === 'ready' ? group : null;
    const mark: TaskMark =
        task.activity === 'idle'
            ? (settled ?? (taskPullRequest(task) ? 'pull' : 'idle'))
            : task.activity;
    return { label: detail || taskActivityLabel(task), mark };
}

export function pullMark(pull: Pick<TaskPull, 'checks' | 'review' | 'state'>) {
    if (pull.state !== 'open' && pull.state !== 'draft') {
        return 'pull';
    }
    if (needsAttention(pull)) {
        return 'attention';
    }
    return pull.state === 'open' ? 'ready' : 'pull';
}

export function isReadyToReview(task: TaskFacts) {
    const pulls = livePulls(task);
    return (
        task.activity === 'idle' &&
        pulls.some((pull) => pull.state === 'open') &&
        !pulls.some(needsAttention)
    );
}

export function taskPullRequest(task: Pick<TaskListItem, 'pullStatuses'>) {
    const pulls = livePulls(task);
    return (
        pulls.find((pull) => pull.deploymentFailed) ??
        pulls.find(needsAttention) ??
        pulls.find(
            (pull) => pull.state === 'open' && (pull.review === 'none' || pull.checks === 'pending')
        ) ??
        pulls.find((pull) => pull.state === 'open') ??
        pulls[0] ??
        null
    );
}

function livePulls(task: Pick<TaskListItem, 'pullStatuses'>) {
    return (task.pullStatuses ?? []).filter(
        (pull) => pull.deploymentFailed || pull.state === 'open' || pull.state === 'draft'
    );
}

function needsAttention(pull: Pick<TaskPull, 'checks' | 'deploymentFailed' | 'review'>) {
    return (
        pull.deploymentFailed || pull.checks === 'failing' || pull.review === 'changes-requested'
    );
}

export function pullLabel(pull: TaskPull) {
    if (pull.deploymentFailed) {
        return 'Deployment failed';
    }
    if (pull.checks === 'failing') {
        return 'Checks failed';
    }
    if (pull.review === 'changes-requested') {
        return 'Changes requested';
    }
    if (pull.state === 'draft') {
        return 'Draft';
    }
    if (pull.checks === 'pending') {
        return 'Checks running';
    }
    if (pull.review === 'approved') {
        return 'Approved';
    }
    return pull.review === 'none' ? 'Awaiting review' : 'Open';
}

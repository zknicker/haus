import type { TaskListItem } from '@haus/api';

export function taskProgress(task: Pick<TaskListItem, 'activity' | 'pullStatuses'>) {
    const live = (task.pullStatuses ?? []).filter(
        (pr) => pr.deploymentFailed || pr.state === 'open' || pr.state === 'draft'
    );
    const problem =
        live.find((pr) => pr.deploymentFailed) ??
        live.find((pr) => pr.checks === 'failing' || pr.review === 'changes-requested');
    const pending = live.find(
        (pr) => pr.state === 'open' && (pr.review === 'none' || pr.checks === 'pending')
    );
    const pull = problem ?? pending ?? live.find((pr) => pr.state === 'open') ?? live[0];
    const detail = [
        task.activity === 'failed' ? 'Run failed' : null,
        task.activity === 'waiting' ? 'Computer offline' : null,
        pull ? `PR #${pull.number} · ${pullLabel(pull)}` : null,
    ]
        .filter(Boolean)
        .join(' · ');
    if (task.activity === 'failed' || problem) {
        return { group: 'attention', detail } as const;
    }
    if (task.activity === 'idle' && pending) {
        return { group: 'waiting', detail } as const;
    }
    return { group: task.activity, detail } as const;
}

function pullLabel(pr: NonNullable<TaskListItem['pullStatuses']>[number]) {
    if (pr.deploymentFailed) {
        return 'Deployment failed';
    }
    if (pr.checks === 'failing') {
        return 'Checks failed';
    }
    if (pr.review === 'changes-requested') {
        return 'Changes requested';
    }
    if (pr.state === 'draft') {
        return 'Draft';
    }
    if (pr.checks === 'pending') {
        return 'Checks running';
    }
    if (pr.review === 'approved') {
        return 'Approved';
    }
    return pr.review === 'none' ? 'Awaiting review' : 'Open';
}

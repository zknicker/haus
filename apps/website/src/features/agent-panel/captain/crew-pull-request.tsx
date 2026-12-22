import type { taskPullRequest } from '../../tasks/task-progress.ts';
import { pullRequestStateChip } from '../../tasks/work/task-work-model.ts';

export function CrewPullRequest({
    pull,
}: {
    pull: NonNullable<ReturnType<typeof taskPullRequest>>;
}) {
    return (
        <>
            {pullRequestStateChip[pull.state].label}{' '}
            <span className="text-success">+{pull.additions}</span>
            <span className="text-danger"> −{pull.deletions}</span>
        </>
    );
}

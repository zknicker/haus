import type { PullRequestPage } from '@haus/api';
import { Chip } from '@heroui/react';
import { Link } from 'react-router-dom';
import { DiffStatBadge } from '../../components/diff/diff-view.tsx';
import { RelativeTime } from '../../components/time/relative-time.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { taskRoute } from '../servers/server-routes.ts';
import { pullRequestStateChip } from '../tasks/work/task-work-model.ts';

export function PullRequestHeader({ page }: { page: PullRequestPage }) {
    const { reading } = page;
    const chip = pullRequestStateChip[reading.state];
    return (
        <header className="issue-header">
            <p className="issue-header__meta">
                {reading.repository}#{reading.number} · opened
                {page.author ? ` by ${page.author.login}` : null}{' '}
                <RelativeTime value={page.createdAt} />
            </p>
            <h1 className="issue-header__title">{reading.title}</h1>
            <div className="text-muted flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm">
                <Chip color={chip.color} size="sm" variant="soft">
                    <Chip.Label>{chip.label}</Chip.Label>
                </Chip>
                <span className="min-w-0 break-all">
                    <span className="text-foreground font-mono text-xs">{page.headRef}</span> into{' '}
                    <span className="text-foreground font-mono text-xs">{page.baseRef}</span>
                </span>
                <span className="flex items-baseline gap-2 tabular-nums">
                    <DiffStatBadge additions={reading.additions} deletions={reading.deletions} />
                    {reading.changedFiles} {reading.changedFiles === 1 ? 'file' : 'files'}
                </span>
                <PullRequestTasks tasks={page.tasks} />
            </div>
        </header>
    );
}

function PullRequestTasks({ tasks }: Pick<PullRequestPage, 'tasks'>) {
    const { server } = useServerContext();
    return tasks.map((task) => (
        <Link
            className="text-accent hover:text-accent-hover max-w-80 truncate"
            key={task.id}
            to={taskRoute(server.slug, task.shortId)}
        >
            {task.title}
        </Link>
    ));
}

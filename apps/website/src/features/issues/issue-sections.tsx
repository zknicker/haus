import type { Issue, IssueDetail } from '@haus/api';
import { ListView } from '@heroui-pro/react';
import { GitPullRequestIcon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { opensPlace } from '../../hooks/desktop-tabs/tab-open-gesture.ts';
import { useTasksById } from '../../hooks/tasks/use-tasks-by-id.ts';
import { useOpenPullRequest } from '../pull-requests/use-open-pull-request.ts';
import { TaskActivityChip } from '../tasks/task-activity.tsx';
import { TaskStarterMark, useTaskStarters } from '../tasks/task-list-badges.tsx';
import { taskProgress } from '../tasks/task-progress.ts';
import { useOpenTask } from '../tasks/use-open-task.ts';
import { pullRequestStateChip } from '../tasks/work/task-work-model.ts';
import { IssueAssigneeMark } from './issue-facts.tsx';
import { IssueStateMark } from './issue-glyphs.tsx';
import { useOpenIssue } from './use-open-issue.ts';

export function IssueSection({
    children,
    count,
    title,
}: {
    children: React.ReactNode;
    count?: string;
    title: string;
}) {
    return (
        <section aria-label={title} className="issue-section">
            <h2 className="issue-section__title">
                {title}
                {count ? <span className="issue-section__count">{count}</span> : null}
            </h2>
            {children}
        </section>
    );
}

export function IssueLinkedTasks({ issue }: { issue: Issue }) {
    const tasks = useTasksById(issue.serverId, { enabled: issue.taskIds.length > 0 });
    const openTask = useOpenTask();
    const starter = useTaskStarters(issue.serverId);
    const linked = issue.taskIds.flatMap((taskId) => tasks.get(taskId) ?? []);
    if (issue.taskIds.length === 0) {
        return null;
    }
    return (
        <IssueSection title="Tasks" count={String(issue.taskIds.length)}>
            <ListView
                aria-label="Linked tasks"
                className="task-list"
                onAction={(key) => {
                    const task = tasks.get(String(key));
                    if (task) {
                        openTask(task);
                    }
                }}
                variant="secondary"
            >
                {linked.map((task) => (
                    <ListView.Item id={task.id} key={task.id} textValue={task.title}>
                        <ListView.ItemContent>
                            <TaskStarterMark starter={starter(task.createdBy)} />
                            <span className="flex min-w-0 flex-col">
                                <ListView.Title className="min-w-0">{task.title}</ListView.Title>
                                <span className="text-muted text-xs">
                                    {taskProgress(task).detail}
                                </span>
                            </span>
                        </ListView.ItemContent>
                        <ListView.ItemAction>
                            <span className="task-list__facts">
                                {task.id === assigneeTaskId(issue) ? (
                                    <span className="text-muted text-xs">Assignee</span>
                                ) : null}
                                <TaskActivityChip task={task} />
                            </span>
                        </ListView.ItemAction>
                    </ListView.Item>
                ))}
            </ListView>
        </IssueSection>
    );
}

export function IssuePullRequests({ pullRequests }: Pick<IssueDetail, 'pullRequests'>) {
    const openPullRequest = useOpenPullRequest();
    if (pullRequests.length === 0) {
        return null;
    }
    return (
        <IssueSection title="Pull requests">
            <ListView
                aria-label="Pull requests"
                className="task-list"
                onAction={(key) => openPullRequest(String(key))}
                variant="secondary"
            >
                {pullRequests.map((pull) => (
                    <ListView.Item
                        {...opensPlace}
                        id={`https://github.com/${pull.repository}/pull/${pull.number}`}
                        key={`${pull.repository}#${pull.number}`}
                        textValue={`${pull.repository}#${pull.number}`}
                    >
                        <ListView.ItemContent>
                            <Icon
                                aria-hidden="true"
                                className="text-muted"
                                icon={GitPullRequestIcon}
                                size={16}
                            />
                            <ListView.Title className="min-w-0">
                                {pull.repository}#{pull.number}
                            </ListView.Title>
                        </ListView.ItemContent>
                        <ListView.ItemAction>
                            {pull.state ? (
                                <span className="text-muted text-xs">
                                    {pullRequestStateChip[pull.state].label}
                                </span>
                            ) : null}
                        </ListView.ItemAction>
                    </ListView.Item>
                ))}
            </ListView>
        </IssueSection>
    );
}

export function IssueSubIssues({ subIssues }: Pick<IssueDetail, 'subIssues'>) {
    const openIssue = useOpenIssue();
    if (subIssues.length === 0) {
        return null;
    }
    const closed = subIssues.filter((sub) => sub.state.type === 'closed').length;
    return (
        <IssueSection count={`${closed}/${subIssues.length} closed`} title="Sub-issues">
            <ListView
                aria-label="Sub-issues"
                className="task-list"
                onAction={(key) => {
                    const sub = subIssues.find((candidate) => candidate.id === key);
                    if (sub) {
                        openIssue(sub);
                    }
                }}
                variant="secondary"
            >
                {subIssues.map((sub) => (
                    <ListView.Item id={sub.id} key={sub.id} textValue={`${sub.code} ${sub.title}`}>
                        <ListView.ItemContent>
                            <IssueStateMark state={sub.state.id} />
                            <span className="task-list__key">{sub.code}</span>
                            <ListView.Title className="min-w-0">{sub.title}</ListView.Title>
                        </ListView.ItemContent>
                        <ListView.ItemAction>
                            <IssueAssigneeMark assignee={sub.assignee} />
                        </ListView.ItemAction>
                    </ListView.Item>
                ))}
            </ListView>
        </IssueSection>
    );
}

function assigneeTaskId(issue: Issue) {
    return issue.assignee?.kind === 'task' ? issue.assignee.taskId : null;
}

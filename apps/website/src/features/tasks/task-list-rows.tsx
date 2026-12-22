import type { Task } from '@haus/api';
import { ListView } from '@heroui-pro/react';
import { Disclosure } from '@heroui/react';
import { GitPullRequestIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { TaskActivityGlyph, TaskActivityMark } from './task-activity-glyph.tsx';
import { TaskActivityChip } from './task-activity.tsx';
import {
    TaskProjectBadge,
    LinkedIssue,
    TaskStarterMark,
    useTaskStarters,
} from './task-list-badges.tsx';
import { TaskMenu } from './task-menu.tsx';
import { taskProgress } from './task-progress.ts';
import { TaskStateDisc } from './task-state-disc.tsx';
import {
    groupTasks,
    type TaskGroup,
    type TaskGroupId,
    type TaskView,
    taskAge,
    taskGroupLabels,
    taskListCode,
} from './tasks-page-model.ts';
import { useOpenTask } from './use-open-task.ts';
import { useTaskIssueCodes } from './use-task-facts.ts';

export function TaskListRows({ tasks, view }: { tasks: readonly Task[]; view: TaskView }) {
    const { server } = useServerContext();
    const now = useRelativeNow(60_000);
    const [collapsed, setCollapsed] = React.useState<ReadonlySet<string>>(() => new Set());
    const facts = useTaskRowFacts(server.id);
    return (
        <div className="issue-list">
            {groupTasks(tasks, view).map((group) => (
                <TaskGroupSection
                    expanded={!collapsed.has(group.id)}
                    facts={facts}
                    group={group}
                    key={group.id}
                    now={now}
                    onExpandedChange={(expanded) =>
                        setCollapsed((current) => toggled(current, group.id, !expanded))
                    }
                />
            ))}
        </div>
    );
}

type TaskRowFacts = ReturnType<typeof useTaskRowFacts>;

function useTaskRowFacts(serverId: string) {
    const issueCodes = useTaskIssueCodes(serverId);
    const starters = useTaskStarters(serverId);
    return { issueCodes, serverId, starters };
}

function TaskGroupSection({
    expanded,
    facts,
    group,
    now,
    onExpandedChange,
}: {
    expanded: boolean;
    facts: TaskRowFacts;
    group: TaskGroup;
    now: number;
    onExpandedChange: (expanded: boolean) => void;
}) {
    const openTask = useOpenTask();
    const label = taskGroupLabels[group.id];
    return (
        <Disclosure
            className="issue-list__group"
            isExpanded={expanded}
            onExpandedChange={onExpandedChange}
        >
            <Disclosure.Heading>
                <Disclosure.Trigger>
                    <TaskGroupMark group={group.id} />
                    {label}
                    <span className="task-list__group-count">{group.tasks.length}</span>
                    <Disclosure.Indicator />
                </Disclosure.Trigger>
            </Disclosure.Heading>
            <Disclosure.Content>
                <ListView
                    aria-label={`${label} tasks`}
                    className="task-list"
                    onAction={(key) => {
                        const task = group.tasks.find((candidate) => candidate.id === key);
                        if (task) {
                            openTask(task);
                        }
                    }}
                    variant="secondary"
                >
                    {group.tasks.map((task) => (
                        <TaskListRow
                            facts={facts}
                            key={task.id}
                            now={now}
                            showStatus={group.id === 'archived'}
                            task={task}
                        />
                    ))}
                </ListView>
            </Disclosure.Content>
        </Disclosure>
    );
}

function TaskGroupMark({ group }: { group: TaskGroupId }) {
    switch (group) {
        case 'archived':
            return <TaskStateDisc state="archived" />;
        case 'attention':
            return null;
        case 'ready':
            return (
                <Icon
                    aria-hidden="true"
                    className="text-accent"
                    icon={GitPullRequestIcon}
                    size={16}
                />
            );
        default:
            return <TaskActivityMark activity={group} />;
    }
}

function TaskListRow({
    facts,
    now,
    showStatus,
    task,
}: {
    facts: TaskRowFacts;
    now: number;
    showStatus: boolean;
    task: Task;
}) {
    const code = facts.issueCodes ? taskListCode(task, facts.issueCodes) : null;
    const starter = facts.starters(task.createdBy);
    const detail = showStatus ? '' : taskProgress(task).detail;
    return (
        <ListView.Item id={task.id} textValue={task.title}>
            <ListView.ItemContent>
                <TaskStarterMark starter={starter} />
                <div className="min-w-0">
                    <ListView.Title className="truncate">{task.title}</ListView.Title>
                    <div className="text-muted truncate text-xs" title={detail || undefined}>
                        {starter.label}
                        {detail ? ' · ' + detail : null}
                    </div>
                </div>
            </ListView.ItemContent>
            <ListView.ItemAction>
                <span className="task-list__facts">
                    {code ? <LinkedIssue code={code} /> : null}
                    <span className="task-list__badges">
                        <TaskProjectBadge projectId={task.projectId} serverId={facts.serverId} />
                    </span>
                    {showStatus ? <TaskActivityGlyph task={task} /> : null}
                    {showStatus && task.activity === 'failed' ? (
                        <TaskActivityChip task={task} />
                    ) : null}
                    <span
                        className="task-list__age"
                        title={`Created ${createdFormat.format(new Date(task.createdAt))}`}
                    >
                        {taskAge(task, now)}
                    </span>
                    <span className="task-list__menu">
                        <TaskMenu task={task} />
                    </span>
                </span>
            </ListView.ItemAction>
        </ListView.Item>
    );
}

function toggled(current: ReadonlySet<string>, id: string, collapse: boolean) {
    const next = new Set(current);
    if (collapse) {
        next.add(id);
    } else {
        next.delete(id);
    }
    return next;
}

const createdFormat = new Intl.DateTimeFormat(undefined, {
    dateStyle: 'medium',
    timeStyle: 'short',
});

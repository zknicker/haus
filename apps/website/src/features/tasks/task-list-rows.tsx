import type { Task } from '@haus/api';
import { ListView } from '@heroui-pro/react';
import { Disclosure } from '@heroui/react';
import * as React from 'react';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { useKeyColumnWidth } from '../../hooks/use-key-column-width.ts';
import { useServerContext } from '../servers/server-context.ts';
import { TaskActivityGlyph, TaskActivityMark } from './task-activity-glyph.tsx';
import { TaskActivityChip } from './task-activity.tsx';
import {
    TaskMachineBadge,
    TaskModelBadge,
    TaskProjectBadge,
    TaskListKey,
    TaskStarterMark,
    useTaskStarters,
} from './task-list-badges.tsx';
import { TaskMenu } from './task-menu.tsx';
import { TaskStateDisc } from './task-state-disc.tsx';
import {
    groupTasks,
    spansMachines,
    type TaskGroup,
    type TaskView,
    taskAge,
    taskGroupLabels,
    taskListCode,
} from './tasks-page-model.ts';
import { useOpenTask } from './use-open-task.ts';
import {
    useMachineLabels,
    useModelLabels,
    useModelLabelsLoaded,
    useTaskIssueCodes,
} from './use-task-facts.ts';

export function TaskListRows({ tasks, view }: { tasks: readonly Task[]; view: TaskView }) {
    const { server } = useServerContext();
    const now = useRelativeNow(60_000);
    const listRef = useKeyColumnWidth<HTMLDivElement>();
    const [collapsed, setCollapsed] = React.useState<ReadonlySet<string>>(() => new Set());
    const facts = useTaskRowFacts(server.id, tasks);
    return (
        <div className="issue-list" ref={listRef}>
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

function useTaskRowFacts(serverId: string, tasks: readonly Task[]) {
    const machines = useMachineLabels(serverId);
    const labels = useModelLabels(serverId);
    const models = useModelLabelsLoaded(serverId) ? labels : null;
    const issueCodes = useTaskIssueCodes(serverId);
    const starters = useTaskStarters(serverId);
    const showMachines = spansMachines(tasks);
    return { issueCodes, machines, models, serverId, showMachines, starters };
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
                    {group.id === 'archived' ? (
                        <TaskStateDisc state="archived" />
                    ) : (
                        <TaskActivityMark activity={group.id} />
                    )}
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
    const machine =
        facts.showMachines && task.computerId ? facts.machines.get(task.computerId) : undefined;
    return (
        <ListView.Item id={task.id} textValue={task.title}>
            <ListView.ItemContent>
                <TaskStarterMark starter={facts.starters(task.createdBy)} />
                <TaskListKey code={code} />
                <ListView.Title className="min-w-0">{task.title}</ListView.Title>
            </ListView.ItemContent>
            <ListView.ItemAction>
                <span className="task-list__facts">
                    <span className="task-list__badges">
                        <TaskProjectBadge projectId={task.projectId} serverId={facts.serverId} />
                        {task.model && facts.models ? (
                            <TaskModelBadge
                                label={facts.models.get(task.model) ?? null}
                                model={task.model}
                            />
                        ) : null}
                        {machine ? <TaskMachineBadge label={machine} /> : null}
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

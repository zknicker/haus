import type { TaskListItem } from '@haus/api';
import { Command } from '@heroui-pro/react';
import { useMemo } from 'react';
import { opensPlace } from '../../hooks/desktop-tabs/tab-open-gesture.ts';
import { useTaskList } from '../../hooks/tasks/use-task-list.ts';
import { formatRelativeTime } from '../../lib/format.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { TaskActivityGlyph } from '../tasks/task-activity-glyph.tsx';
import { useCommandMenu } from './command-menu-provider.tsx';
import { commandMenuTasks, taskMenuTime } from './command-menu-task-model.ts';

const noTasks: TaskListItem[] = [];

export function CommandMenuTasks({
    onOpenTask,
    serverId,
}: {
    onOpenTask: (task: TaskListItem) => void;
    serverId: string;
}) {
    const { close, query } = useCommandMenu();
    const typed = query.trim();
    const active = hausTrpc.task.listActive.useQuery({ serverId }, queryPolicy.syncedSnapshot).data;
    const archived = useTaskList(serverId, { archived: true }, { enabled: typed !== '' }).data;
    const tasks = useMemo(
        () =>
            commandMenuTasks({
                active: active ?? noTasks,
                archived: archived ?? noTasks,
                query: typed,
            }),
        [active, archived, typed]
    );
    const open = (task: TaskListItem) => {
        onOpenTask(task);
        close();
    };
    return (
        <>
            <TaskGroup heading="Tasks" onOpen={open} query={query} tasks={tasks.active} />
            <TaskGroup
                heading="Archived tasks"
                onOpen={open}
                query={query}
                tasks={tasks.archived}
            />
        </>
    );
}

function TaskGroup({
    heading,
    onOpen,
    query,
    tasks,
}: {
    heading: string;
    onOpen: (task: TaskListItem) => void;
    query: string;
    tasks: readonly TaskListItem[];
}) {
    if (tasks.length === 0) {
        return null;
    }
    return (
        <Command.Group heading={heading}>
            {tasks.map((task) => (
                <Command.Item
                    id={`task:${task.id}`}
                    key={task.id}
                    {...opensPlace}
                    onAction={() => onOpen(task)}
                    textValue={`${task.title} ${query}`}
                >
                    <TaskActivityGlyph task={task} />
                    <span className="min-w-0 flex-1 truncate font-medium">{task.title}</span>
                    <span className="text-muted shrink-0 text-sm">
                        {formatRelativeTime(taskMenuTime(task))}
                    </span>
                </Command.Item>
            ))}
        </Command.Group>
    );
}

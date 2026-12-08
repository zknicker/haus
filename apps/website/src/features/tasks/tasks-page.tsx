import { EmptyState } from '@heroui-pro/react';
import { Alert02Icon, Task01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import { useTabId } from '../../hooks/desktop-tabs/tab-presence.ts';
import { useTaskList } from '../../hooks/tasks/use-task-list.ts';
import { useSetSearchParam } from '../issues/issue-filter-select.tsx';
import { FilterChipRow } from '../page-header/filter-chip-row.tsx';
import { HeaderFilterMenu } from '../page-header/header-filter-menu.tsx';
import { ViewTabs } from '../page-header/view-tabs.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { PageColumn } from '../shell/page-column.tsx';
import { useTaskFilterFields } from './task-filter-fields.ts';
import { TaskListRows } from './task-list-rows.tsx';
import {
    filterTasks,
    readTaskFilters,
    readTaskView,
    type TaskView,
    taskListFilters,
    tasksForView,
    taskViews,
} from './tasks-page-model.ts';

export function TasksPage() {
    const { server } = useServerContext();
    const [params] = useSearchParams();
    const view = readTaskView(params);
    const tasks = useTaskList(server.id, taskListFilters(view));
    const { captain, machine, model, status } = readTaskFilters(params);
    const shown = React.useMemo(
        () =>
            tasks.data
                ? filterTasks(tasksForView(tasks.data, view), { captain, machine, model, status })
                : null,
        [tasks.data, view, captain, machine, model, status]
    );
    const fields = useTaskFilterFields(server.id);
    const inTab = useTabId() !== null;

    return (
        <div className="min-h-0 flex-1 overflow-y-auto">
            <PageColumn className="@container max-w-none gap-3 px-3 pt-3">
                {inTab ? null : <TasksViewNav />}
                <FilterChipRow fields={fields} label="Task" />
                {shown === null ? (
                    tasks.error ? (
                        <TasksEmpty unavailable view={view} />
                    ) : null
                ) : shown.length === 0 ? (
                    <TasksEmpty view={view} />
                ) : (
                    <TaskListRows tasks={shown} view={view} />
                )}
            </PageColumn>
        </div>
    );
}

export function TasksBandControls() {
    const { server } = useServerContext();
    return (
        <TooltipGroup placement="bottom">
            <HeaderFilterMenu fields={useTaskFilterFields(server.id)} />
        </TooltipGroup>
    );
}

export function TasksViewNav() {
    const [params] = useSearchParams();
    const view = readTaskView(params);
    const setParam = useSetSearchParam();
    return (
        <ViewTabs
            items={taskViews}
            label="Tasks"
            onChange={(next) => setParam('view', next === 'mine' ? null : next)}
            selected={view}
        />
    );
}

function TasksEmpty({ unavailable = false, view }: { unavailable?: boolean; view: TaskView }) {
    const title = unavailable
        ? 'Tasks unavailable'
        : view === 'archived'
          ? 'No archived tasks'
          : 'No tasks yet';
    return (
        <EmptyState>
            <EmptyState.Header>
                <EmptyState.Media variant="icon">
                    <Icon aria-hidden="true" icon={unavailable ? Alert02Icon : Task01Icon} />
                </EmptyState.Media>
                <EmptyState.Title>{title}</EmptyState.Title>
                {unavailable || view === 'archived' ? null : (
                    <EmptyState.Description>
                        Start one from Home, or ask a Captain to.
                    </EmptyState.Description>
                )}
            </EmptyState.Header>
        </EmptyState>
    );
}

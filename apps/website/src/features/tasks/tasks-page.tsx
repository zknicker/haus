import { EmptyState } from '@heroui-pro/react';
import { Alert02Icon, Task01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useSearchParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import { useTaskList } from '../../hooks/tasks/use-task-list.ts';
import { useSetSearchParam } from '../issues/issue-filter-select.tsx';
import { FilterChipRow } from '../page-header/filter-chip-row.tsx';
import { HeaderFilterMenu } from '../page-header/header-filter-menu.tsx';
import { WorkScope } from '../page-header/work-nav.tsx';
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
    const { captain, machine, model, project, status } = readTaskFilters(params);
    const shown = React.useMemo(
        () =>
            tasks.data
                ? filterTasks(tasksForView(tasks.data, view), {
                      captain,
                      machine,
                      model,
                      project,
                      status,
                  })
                : null,
        [tasks.data, view, captain, machine, model, project, status]
    );
    const fields = useTaskFilterFields(server.id);

    return (
        <div className="min-h-0 flex-1 overflow-y-auto" data-page-scroll="">
            <PageColumn className="@container max-w-none gap-3 px-3 pt-3">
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
            <ViewMenu />
            <HeaderFilterMenu fields={useTaskFilterFields(server.id)} />
        </TooltipGroup>
    );
}

function ViewMenu() {
    const [params] = useSearchParams();
    const view = readTaskView(params);
    const setParam = useSetSearchParam();
    return (
        <WorkScope
            items={taskViews}
            label="Task view"
            onChange={(next) => setParam('view', next === 'all' ? null : next)}
            selected={view}
        />
    );
}

function TasksEmpty({ unavailable = false, view }: { unavailable?: boolean; view: TaskView }) {
    const title = unavailable
        ? 'Tasks unavailable'
        : view === 'archived'
          ? 'No archived tasks'
          : view === 'mine'
            ? 'No tasks you follow'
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
                        {view === 'mine'
                            ? 'Choose Active tasks to see work across the Server.'
                            : 'Start one from Home, or ask a Captain to.'}
                    </EmptyState.Description>
                )}
            </EmptyState.Header>
        </EmptyState>
    );
}

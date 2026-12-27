import { Sidebar } from '@heroui-pro/react';
import { Button, Link, Tooltip } from '@heroui/react';
import { Add01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useHasAgents } from '../../hooks/members/use-agents.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { tasksRoute } from '../servers/server-routes.ts';
import { CapySection } from './capy-section.tsx';
import { OpenTaskNavigationRow } from './capy-sidebar-rows.tsx';
import { toggleFoldedTask, useFoldedTasks } from './folded-tasks.ts';
import type { OpenTaskSlot } from './sidebar-layout.ts';
import { visibleTaskRows } from './task-rows.ts';
import { useStartTask } from './use-start-task.ts';

export const TaskSection = React.memo(function TaskSection({
    selectedTaskId,
    serverId,
    slug,
    tasks,
}: {
    selectedTaskId: string | undefined;
    serverId: string;
    slug: string;
    tasks: readonly OpenTaskSlot[];
}) {
    const folded = useFoldedTasks();
    const visible = React.useMemo(() => visibleTaskRows(tasks, folded), [tasks, folded]);

    return (
        <CapySection
            actions={
                <>
                    <AllTasksLink slug={slug} />
                    <NewTaskButton serverId={serverId} slug={slug} />
                </>
            }
            id="tasks"
            label="Tasks"
        >
            <Sidebar.Menu aria-label="Tasks">
                {visible.map(({ task, hidden }) => (
                    <OpenTaskNavigationRow
                        hiddenTasks={hidden}
                        isCurrent={task.taskId === selectedTaskId}
                        key={task.taskId}
                        onToggle={toggleFoldedTask}
                        serverId={serverId}
                        slug={slug}
                        slot={task}
                    />
                ))}
            </Sidebar.Menu>
        </CapySection>
    );
});

function NewTaskButton({ serverId, slug }: { serverId: string; slug: string }) {
    const startTask = useStartTask(slug);
    return (
        <Tooltip>
            <Button
                aria-label="New task"
                className="capy-section-action"
                data-resting
                isDisabled={useHasAgents(serverId) === false}
                isIconOnly
                onPress={startTask}
                size="sm"
                variant="ghost"
            >
                <Icon aria-hidden="true" icon={Add01Icon} size={16} />
            </Button>
            <Tooltip.Content>New task</Tooltip.Content>
        </Tooltip>
    );
}

function AllTasksLink({ slug }: { slug: string }) {
    const href = tasksRoute(slug);
    const ref = usePressNavigationWith(useSidebarNavigate(), href);
    return (
        <Link
            aria-label="All tasks"
            className="text-muted hover:text-foreground text-xs no-underline"
            href={href}
            ref={ref}
        >
            All
        </Link>
    );
}

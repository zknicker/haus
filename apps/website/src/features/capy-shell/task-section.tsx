import { Sidebar } from '@heroui-pro/react';
import * as React from 'react';
import { taskRoute } from '../servers/server-routes.ts';
import { CapySection } from './capy-section.tsx';
import { OpenTaskNavigationRow } from './capy-sidebar-rows.tsx';
import { toggleFoldedTask, useFoldedTasks } from './folded-tasks.ts';
import type { OpenTaskSlot } from './sidebar-layout.ts';
import { visibleTaskRows } from './task-rows.ts';

export function TaskSection({
    pathname,
    serverId,
    slug,
    tasks,
}: {
    pathname: string;
    serverId: string;
    slug: string;
    tasks: readonly OpenTaskSlot[];
}) {
    const folded = useFoldedTasks();
    const visible = React.useMemo(() => visibleTaskRows(tasks, folded), [tasks, folded]);

    return (
        <CapySection id="tasks" label="Tasks">
            <Sidebar.Menu aria-label="Tasks">
                {visible.map(({ task, hidden }) => (
                    <OpenTaskNavigationRow
                        hiddenTasks={hidden}
                        isCurrent={pathname === taskRoute(slug, task.shortId)}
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
}

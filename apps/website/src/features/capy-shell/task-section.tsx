import { Sidebar } from '@heroui-pro/react';
import * as React from 'react';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { taskRoute } from '../servers/server-routes.ts';
import { CapySection } from './capy-section.tsx';
import { OpenTaskNavigationRow } from './capy-sidebar-rows.tsx';
import type { OpenTaskSlot } from './sidebar-layout.ts';
import { neighborTask, type VisibleTaskRow, visibleTaskRows } from './task-rows.ts';
import type { WalkDirection } from './unread-walk.ts';
import { useTaskShortcut } from './use-window-shortcut.ts';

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
    const [folded, setFolded] = React.useState<ReadonlySet<string>>(new Set());
    const toggle = React.useCallback((id: string) => {
        setFolded((current) => {
            const next = new Set(current);
            if (next.has(id)) {
                next.delete(id);
            } else {
                next.add(id);
            }
            return next;
        });
    }, []);
    const visible = React.useMemo(() => visibleTaskRows(tasks, folded), [tasks, folded]);

    return (
        <CapySection label="Tasks">
            <TaskWalkKeys pathname={pathname} rows={visible} slug={slug} />
            <Sidebar.Menu aria-label="Tasks">
                {visible.map(({ task, hidden }) => (
                    <OpenTaskNavigationRow
                        hiddenTasks={hidden}
                        isCurrent={pathname === taskRoute(slug, task.shortId)}
                        key={task.taskId}
                        onToggle={toggle}
                        serverId={serverId}
                        slug={slug}
                        slot={task}
                    />
                ))}
            </Sidebar.Menu>
        </CapySection>
    );
}

function TaskWalkKeys({
    pathname,
    rows,
    slug,
}: {
    pathname: string;
    rows: readonly VisibleTaskRow[];
    slug: string;
}) {
    const navigate = useSidebarNavigate();
    const walk = (direction: WalkDirection) => {
        const current = rows
            .flatMap(({ hidden, task }) => [task, ...(hidden ?? [])])
            .find((task) => pathname === taskRoute(slug, task.shortId));
        const task = neighborTask(rows, current?.shortId ?? null, direction);
        if (task) {
            navigate(taskRoute(slug, task.shortId));
        }
    };
    useTaskShortcut('next-task', () => walk('next'));
    useTaskShortcut('previous-task', () => walk('previous'));
    return null;
}

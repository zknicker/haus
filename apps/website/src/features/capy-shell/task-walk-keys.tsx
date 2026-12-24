import { useFocusedPathname } from '../../hooks/desktop-panes/use-focused-pane.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { taskRoute } from '../servers/server-routes.ts';
import { useFoldedTasks } from './folded-tasks.ts';
import { neighborTask, visibleTaskRows } from './task-rows.ts';
import type { WalkDirection } from './unread-walk.ts';
import { useOpenTaskSlots } from './use-open-task-slots.ts';
import { useTaskShortcut } from './use-window-shortcut.ts';

export function TaskWalkKeys({ serverId, slug }: { serverId: string; slug: string }) {
    const navigate = useSidebarNavigate();
    const pathname = useFocusedPathname();
    const folded = useFoldedTasks();
    const tasks = useOpenTaskSlots(serverId) ?? [];
    const walk = (direction: WalkDirection) => {
        const current = tasks.find((task) => pathname === taskRoute(slug, task.shortId));
        const rows = visibleTaskRows(tasks, folded);
        const task = neighborTask(rows, current?.shortId ?? null, direction);
        if (task) {
            navigate(taskRoute(slug, task.shortId));
        }
    };
    useTaskShortcut('next-task', () => walk('next'));
    useTaskShortcut('previous-task', () => walk('previous'));
    return null;
}

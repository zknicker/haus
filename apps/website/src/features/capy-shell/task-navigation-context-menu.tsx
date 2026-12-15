import { ContextMenu, Sidebar } from '@heroui-pro/react';
import { Dropdown, Label, Separator } from '@heroui/react';
import { Archive02Icon, ArrowUpRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { useActiveTask } from '../../hooks/tasks/use-active-task.ts';
import { useSetTaskArchived } from '../../hooks/tasks/use-set-task-archived.ts';
import { RowTabItems, runRowTabItem, useRowTabOpeners } from '../shell/open-in-new-tab-item.tsx';
import { RowMoreActions } from '../shell/row-more-actions.tsx';
import { TaskMenuSections } from '../tasks/task-menu-sections.tsx';

export function TaskNavigationContextMenu({
    children,
    disclosure,
    href,
    serverId,
    taskId,
    title,
}: {
    children: React.ReactNode;
    disclosure?: React.ReactNode;
    href: string;
    serverId: string;
    taskId: string;
    title: string;
}) {
    return (
        <>
            <ContextMenu>
                <ContextMenu.Trigger className="flex min-w-0 flex-1 items-center gap-3">
                    {children}
                </ContextMenu.Trigger>
                <ContextMenu.Popover>
                    <TaskRowMenu
                        href={href}
                        serverId={serverId}
                        taskId={taskId}
                        variant="context"
                    />
                </ContextMenu.Popover>
            </ContextMenu>
            {disclosure ?? (
                <RowMoreActions
                    label={title}
                    menu={
                        <TaskRowMenu
                            href={href}
                            serverId={serverId}
                            taskId={taskId}
                            variant="dropdown"
                        />
                    }
                >
                    <ArchiveTaskAction serverId={serverId} taskId={taskId} title={title} />
                </RowMoreActions>
            )}
        </>
    );
}

function ArchiveTaskAction({
    serverId,
    taskId,
    title,
}: {
    serverId: string;
    taskId: string;
    title: string;
}) {
    const archive = useSetTaskArchived();
    const task = useActiveTask(serverId, taskId);
    return (
        <Sidebar.MenuAction
            aria-label={`Archive ${title}`}
            isDisabled={!task || task.chatId === null || archive.isPending}
            onPress={() => {
                if (task) {
                    archive.set(task, true);
                }
            }}
        >
            <Icon aria-hidden="true" icon={Archive02Icon} size={16} />
        </Sidebar.MenuAction>
    );
}

function TaskRowMenu({
    href,
    serverId,
    taskId,
    variant,
}: {
    href: string;
    serverId: string;
    taskId: string;
    variant: 'context' | 'dropdown';
}) {
    const navigate = useSidebarNavigate();
    const tabOpeners = useRowTabOpeners();
    const task = useActiveTask(serverId, taskId);
    if (!task) {
        return null;
    }
    const Menu = variant === 'context' ? ContextMenu.Menu : Dropdown.Menu;
    return (
        <Menu
            aria-label={`${task.title} actions`}
            onAction={(key) => {
                if (key === 'open-task') {
                    navigate(href);
                    return;
                }
                runRowTabItem(tabOpeners, key, href);
            }}
        >
            <ContextMenu.Item id="open-task" textValue={`Open ${task.title}`}>
                <Icon aria-hidden="true" icon={ArrowUpRight01Icon} size={16} />
                <Label>Open task</Label>
            </ContextMenu.Item>
            {tabOpeners ? <RowTabItems /> : null}
            <Separator />
            <TaskMenuSections task={task} />
        </Menu>
    );
}

import { Sidebar } from '@heroui-pro/react';
import { mergeRefs } from '@react-aria/utils';
import * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { usePreloadChat } from '../../hooks/servers/use-preload-chat.ts';
import { useSidebarNavigate } from '../../hooks/shell/sidebar-navigate.tsx';
import { usePressNavigationWith } from '../../hooks/shell/use-press-navigation.ts';
import { usePreloadTask } from '../../hooks/tasks/use-preload-task.ts';
import { cn } from '../../lib/utils.ts';
import { serverChatRoute, taskRoute } from '../servers/server-routes.ts';
import { DmNavigationContextMenu } from '../shell/dm-navigation-context-menu.tsx';
import { RowStatus } from '../shell/row-status.tsx';
import type { OpenTaskSlot } from './sidebar-layout.ts';
import { TaskDisclosure, TaskRails } from './task-branch.tsx';
import { TaskNavigationContextMenu } from './task-navigation-context-menu.tsx';
import { TaskRowHoverCard } from './task-row-hover-card.tsx';
import { TaskRowMark } from './task-row-mark.tsx';
import { TaskRowTitle } from './task-row-title.tsx';
import { useOpenTaskRow, usePersonRow } from './use-capy-sidebar-rows.ts';

interface RowProps {
    isCurrent: boolean;
    serverId: string;
    slug: string;
}

export const OpenTaskNavigationRow = React.memo(function OpenTaskNavigationRow({
    isCurrent,
    serverId,
    slug,
    hiddenTasks,
    slot,
    onToggle,
}: RowProps & {
    hiddenTasks: readonly OpenTaskSlot[] | undefined;
    slot: OpenTaskSlot;
    onToggle: (id: string) => void;
}) {
    const { taskId } = slot;
    const row = useOpenTaskRow(serverId, taskId, hiddenTasks);
    const href = row ? taskRoute(slug, row.shortId) : '';
    const preloadTask = usePreloadTask(serverId, taskId);
    const { preload, rowRef } = useRowNavigation({
        chatId: row?.chatId ?? undefined,
        href,
        preloadPage: preloadTask,
        serverId,
    });
    if (!row) {
        return null;
    }
    const mark =
        row.mark === 'idle' ? null : (
            <TaskRowMark
                captainId={row.captainId}
                label={row.markLabel}
                mark={row.mark}
                rowId={taskId}
                serverId={serverId}
            />
        );
    const working = row.mark === 'working' ? mark : null;
    const state = working ? null : mark;
    const slotTaken = row.unreadCount > 0 || Boolean(slot.descendants);
    return (
        <Sidebar.MenuItem
            href={href}
            id={taskId}
            isCurrent={isCurrent}
            onHoverStart={preload}
            ref={rowRef}
            aria-label={mark === null ? row.title : `${row.title}, ${row.markLabel}`}
            textValue={row.title}
        >
            <TaskNavigationContextMenu
                disclosure={
                    slot.descendants ? (
                        <TaskDisclosure
                            count={slot.descendants}
                            expanded={!hiddenTasks}
                            onToggle={() => onToggle(taskId)}
                            title={row.title}
                            unreadCount={row.unreadCount}
                            working={working}
                        />
                    ) : null
                }
                href={href}
                serverId={serverId}
                taskId={taskId}
                title={row.title}
            >
                <TaskRowHoverCard serverId={serverId} taskId={taskId} title={row.title}>
                    <Sidebar.MenuItemContent>
                        {slot.rails ? <TaskRails rails={slot.rails} /> : null}
                        <Sidebar.MenuLabel
                            className={cn(
                                slot.rails && 'subtask-label',
                                row.unreadCount > 0 && 'text-foreground font-semibold'
                            )}
                        >
                            <TaskRowTitle title={row.title} />
                        </Sidebar.MenuLabel>
                        {slotTaken ? state : null}
                        {slot.descendants ? null : (
                            <RowStatus unreadCount={row.unreadCount} working={working}>
                                {state}
                            </RowStatus>
                        )}
                    </Sidebar.MenuItemContent>
                </TaskRowHoverCard>
            </TaskNavigationContextMenu>
        </Sidebar.MenuItem>
    );
});

export const PersonNavigationRow = React.memo(function PersonNavigationRow({
    chatId,
    isCurrent,
    serverId,
    slug,
}: RowProps & { chatId: string }) {
    const row = usePersonRow(serverId, chatId);
    const href = serverChatRoute(slug, chatId);
    const { preload, rowRef } = useRowNavigation({ chatId, href, serverId });
    if (!row) {
        return null;
    }
    return (
        <Sidebar.MenuItem
            href={href}
            id={chatId}
            isCurrent={isCurrent}
            onHoverStart={preload}
            ref={rowRef}
            textValue={row.name}
        >
            <DmNavigationContextMenu
                agentId={null}
                chatId={chatId}
                chatName={row.name}
                href={href}
                peer="person"
            >
                <Sidebar.MenuIcon>
                    <EntityAvatar name={row.name} size={24} src={row.avatarUrl} />
                </Sidebar.MenuIcon>
                <Sidebar.MenuItemContent>
                    <Sidebar.MenuLabel
                        className={cn(row.unreadCount > 0 && 'text-foreground font-semibold')}
                    >
                        {row.name}
                    </Sidebar.MenuLabel>
                    <RowStatus unreadCount={row.unreadCount} />
                </Sidebar.MenuItemContent>
            </DmNavigationContextMenu>
        </Sidebar.MenuItem>
    );
});

function useRowNavigation({
    chatId,
    href,
    preloadPage,
    serverId,
}: {
    chatId: string | undefined;
    href: string;
    preloadPage?: () => void;
    serverId: string;
}) {
    const { focusRef, preload: preloadChat } = usePreloadChat(serverId, chatId);
    const preload = React.useCallback(() => {
        preloadChat();
        preloadPage?.();
    }, [preloadChat, preloadPage]);
    const pressRef = usePressNavigationWith(useSidebarNavigate(), href, preload);
    const rowRef = React.useMemo(
        () => mergeRefs<HTMLDivElement>(focusRef, pressRef),
        [focusRef, pressRef]
    );
    return { preload, rowRef };
}

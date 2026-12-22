import type { TaskListItem } from '@haus/api';
import * as React from 'react';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { keepInSidebar, useIdleDays } from '../../hooks/tasks/sidebar-idle.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { sortedOpenTaskSlots } from './sidebar-layout.ts';

export function useOpenTaskSlots(serverId: string) {
    const days = useIdleDays();
    const now = useRelativeNow(3_600_000);
    const decisions = hausTrpc.decision.listOpen.useQuery(
        { serverId },
        {
            ...queryPolicy.syncedSnapshot,
            select: (items) =>
                items.flatMap(({ source }) => (source.kind === 'task' ? [source.chatId] : [])),
        }
    ).data;
    const unread = hausTrpc.chat.unreadPreviews.useQuery(
        { serverId },
        {
            ...queryPolicy.syncedSnapshot,
            select: (list) =>
                list.previews.flatMap((preview) => (preview.task ? [preview.chatId] : [])),
        }
    ).data;
    const select = React.useCallback(
        (tasks: TaskListItem[]) => {
            if (days === 'off' || !decisions || !unread) {
                return sortedOpenTaskSlots(tasks);
            }
            const chats = new Set([...unread, ...decisions]);
            const cutoff = now - Number(days) * 86_400_000;
            return sortedOpenTaskSlots(tasks.filter((task) => keepInSidebar(task, cutoff, chats)));
        },
        [days, decisions, unread, now]
    );
    return hausTrpc.task.listActive.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select }
    ).data;
}

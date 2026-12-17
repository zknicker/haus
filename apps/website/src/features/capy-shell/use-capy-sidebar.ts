import type { Agent, Chat, TaskListItem } from '@haus/api';
import * as React from 'react';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { useChatListSelection } from '../../hooks/servers/use-chats.ts';
import { keepInSidebar, useIdleDays } from '../../hooks/tasks/sidebar-idle.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import {
    agentDmChatIds,
    capySidebarSections,
    personChatIds,
    projectIds,
    teamRoomId,
    sortedOpenTaskSlots,
} from './sidebar-layout.ts';

export function useCapySidebarSections(serverId: string) {
    const agentIds = hausTrpc.agent.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select: selectAgentIds }
    ).data;
    const chatLayout = useChatListSelection(serverId, selectChatLayout);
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
    const openTasks = hausTrpc.task.listActive.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select }
    ).data;
    return React.useMemo(
        () =>
            agentIds && chatLayout
                ? capySidebarSections({
                      ...chatLayout,
                      agentIds,
                      openTasks: openTasks ?? [],
                  })
                : null,
        [agentIds, chatLayout, openTasks]
    );
}

function selectChatLayout(chats: Chat[]) {
    return {
        agentDmChatIds: agentDmChatIds(chats),
        personChatIds: personChatIds(chats),
        projectIds: projectIds(chats),
        teamRoomId: teamRoomId(chats),
    };
}

function selectAgentIds(agents: Agent[]) {
    return agents.map((agent) => agent.id);
}

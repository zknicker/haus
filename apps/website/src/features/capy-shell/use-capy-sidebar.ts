import type { Agent, Chat } from '@haus/api';
import * as React from 'react';
import { useChatListSelection } from '../../hooks/servers/use-chats.ts';
import { useServer } from '../../hooks/servers/use-server.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import {
    agentDmChatIds,
    capySidebarSections,
    joinedChannelIds,
    personChatIds,
} from './sidebar-layout.ts';
import { useOpenTaskSlots } from './use-open-task-slots.ts';

export function useCapySidebarSections(serverId: string, slug: string) {
    const agentIds = hausTrpc.agent.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select: selectAgentIds }
    ).data;
    const viewerUserId = useServer(slug).data?.viewerUserId;
    const selectChatLayout = React.useCallback(
        (chats: Chat[]) =>
            viewerUserId
                ? {
                      agentDmChatIds: agentDmChatIds(chats),
                      channelIds: joinedChannelIds(chats, viewerUserId),
                      personChatIds: personChatIds(chats),
                  }
                : null,
        [viewerUserId]
    );
    const chatLayout = useChatListSelection(serverId, selectChatLayout);
    const openTasks = useOpenTaskSlots(serverId);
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

function selectAgentIds(agents: Agent[]) {
    return agents.map((agent) => agent.id);
}

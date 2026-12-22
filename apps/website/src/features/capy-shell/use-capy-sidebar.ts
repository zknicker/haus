import type { Agent, Chat } from '@haus/api';
import * as React from 'react';
import { useChatListSelection } from '../../hooks/servers/use-chats.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import {
    agentDmChatIds,
    capySidebarSections,
    personChatIds,
    projectIds,
    teamRoomId,
} from './sidebar-layout.ts';
import { useOpenTaskSlots } from './use-open-task-slots.ts';

export function useCapySidebarSections(serverId: string) {
    const agentIds = hausTrpc.agent.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select: selectAgentIds }
    ).data;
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

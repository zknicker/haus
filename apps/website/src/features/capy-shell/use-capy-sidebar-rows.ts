import type { Agent, Chat, ChatUnreadPreviewList, TaskListItem } from '@haus/api';
import type { ServerMemberDirectory } from '@haus/api/membership';
import * as React from 'react';
import { useAgentDmEntry, useChatListSelection } from '../../hooks/servers/use-chats.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { queryPolicy } from '../../lib/query-policy.ts';
import { taskMark } from '../tasks/task-progress.ts';
import type { OpenTaskSlot } from './sidebar-layout.ts';
import { captainRow, openTaskRow, personRow, taskUnread } from './sidebar-model.ts';

export function useCaptainRow(serverId: string, agentId: string) {
    const select = React.useCallback(
        (agents: Agent[]) => {
            const agent = agents.find((entry) => entry.id === agentId);
            return agent
                ? {
                      availability: agent.availability,
                      avatarUrl: agent.avatarUrl,
                      displayName: agent.displayName,
                      id: agent.id,
                  }
                : undefined;
        },
        [agentId]
    );
    const agent = hausTrpc.agent.list.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select }
    ).data;
    const dm = useAgentDmEntry(serverId, agentId);
    return agent ? captainRow(agent, dm) : undefined;
}

export function usePersonRow(serverId: string, chatId: string) {
    const select = React.useCallback(
        (chats: Chat[]) => {
            const chat = chats.find((entry) => entry.id === chatId);
            return chat
                ? { id: chat.id, peerUserId: chat.peerUserId, unreadCount: chat.unreadCount }
                : undefined;
        },
        [chatId]
    );
    const chat = useChatListSelection(serverId, select);
    const member = useMember(serverId, chat?.peerUserId ?? null);
    return chat ? personRow(chat, member) : undefined;
}

export function useOpenTaskRow(serverId: string, taskId: string, hidden?: readonly OpenTaskSlot[]) {
    const hiddenIds = React.useMemo(
        () => hidden && new Set(hidden.map((item) => item.taskId)),
        [hidden]
    );
    const hiddenChats = React.useMemo(
        () => hidden && new Set(hidden.map((item) => item.chatId)),
        [hidden]
    );
    const selectTask = React.useCallback(
        (tasks: TaskListItem[]) => {
            const task = tasks.find((entry) => entry.id === taskId);
            const running =
                hiddenIds && task?.activity !== 'working'
                    ? tasks.find((entry) => hiddenIds.has(entry.id) && entry.activity === 'working')
                    : undefined;
            if (!task) {
                return undefined;
            }
            const { label, mark } = taskMark(running ?? task);
            return {
                captainId: (running ?? task).captainId,
                chatId: task.chatId,
                id: task.id,
                mark,
                markLabel: label,
                shortId: task.shortId,
                title: task.title,
            };
        },
        [taskId, hiddenIds]
    );
    const task = hausTrpc.task.listActive.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select: selectTask }
    ).data;
    const chatId = task?.chatId ?? null;
    const selectUnread = React.useCallback(
        (list: ChatUnreadPreviewList) => ({
            unreadCount: list.previews.reduce(
                (total, preview) =>
                    preview.chatId === chatId || hiddenChats?.has(preview.chatId)
                        ? total + taskUnread(preview).unreadCount
                        : total,
                0
            ),
        }),
        [chatId, hiddenChats]
    );
    const unread = hausTrpc.chat.unreadPreviews.useQuery(
        { serverId },
        { ...queryPolicy.syncedSnapshot, select: selectUnread }
    ).data;
    return task ? openTaskRow({ task, unread: unread ?? { unreadCount: 0 } }) : undefined;
}

export function useViewer(serverId: string) {
    return (
        hausTrpc.member.list.useQuery(
            { serverId },
            { ...queryPolicy.syncedSnapshot, select: selectViewer }
        ).data ?? noViewer
    );
}

function useMember(serverId: string, userId: string | null) {
    const select = React.useCallback(
        (list: ServerMemberDirectory) => {
            const member = list.members.find((entry) => entry.userId === userId);
            return member
                ? {
                      avatarUrl: member.avatarUrl,
                      displayName: member.displayName,
                      userId: member.userId,
                  }
                : undefined;
        },
        [userId]
    );
    return hausTrpc.member.list.useQuery({ serverId }, { ...queryPolicy.syncedSnapshot, select })
        .data;
}

function selectViewer(list: ServerMemberDirectory) {
    return { viewerUserId: list.viewerUserId };
}

const noViewer: { viewerUserId: string | null } = { viewerUserId: null };

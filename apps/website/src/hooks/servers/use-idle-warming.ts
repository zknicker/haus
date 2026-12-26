import type { Chat } from '@haus/api';
import { useQueryClient } from '@tanstack/react-query';
import * as React from 'react';
import { isChannelMember } from '../../lib/channel-membership.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { createIdleReads, type IdleReads, scheduleIdle } from '../../lib/idle-reads.ts';
import { preloadCaptainPanelReads } from '../members/captain-panel-reads.ts';
import { preloadTaskReads, type TaskToPreload } from '../tasks/use-preload-task.ts';
import { mainPageReads, settingsPageReads } from './page-reads.ts';
import { hasCachedChatReads, preloadChatReads } from './use-preload-chat.ts';

const recentCount = 8;
const warmConcurrency = 2;

type WarmTask = TaskToPreload & { createdAt: string; id: string };

export function useIdleWarming({
    canOperate,
    chats,
    isOwner,
    serverId,
    tasks,
    viewerUserId,
}: {
    canOperate: boolean;
    chats: readonly Chat[] | undefined;
    isOwner: boolean;
    serverId: string;
    tasks: readonly WarmTask[] | undefined;
    viewerUserId: string;
}) {
    const utils = hausTrpc.useUtils();
    const queryClient = useQueryClient();
    const idle = React.useRef<IdleReads | null>(null);

    React.useEffect(() => {
        const next = createIdleReads({ concurrency: warmConcurrency, schedule: scheduleIdle });
        idle.current = next;
        return () => {
            next.dispose();
            idle.current = null;
        };
    }, []);

    React.useEffect(() => {
        if (!(chats && tasks)) {
            return;
        }
        const context = { canOperate, isOwner, queryClient, serverId, utils };
        const reads = [
            ...mainPageReads(context),
            ...chatsToWarm(chats, viewerUserId, recentCount).map(({ id: chatId, peerAgentId }) => ({
                key: `chat:${chatId}`,
                read: () =>
                    Promise.all([
                        hasCachedChatReads(queryClient, utils, serverId, chatId)
                            ? undefined
                            : preloadChatReads({ chatId, queryClient, serverId, utils }),
                        peerAgentId
                            ? preloadCaptainPanelReads({
                                  agentId: peerAgentId,
                                  canOperate,
                                  serverId,
                                  utils,
                              })
                            : undefined,
                    ]),
            })),
            ...settingsPageReads(context),
            ...newestTasks(tasks, recentCount).map((task) => ({
                key: `task:${task.id}`,
                read: () => preloadTaskReads({ queryClient, serverId, task, utils }),
            })),
        ];
        idle.current?.enqueue(reads);
    }, [canOperate, chats, isOwner, queryClient, serverId, tasks, utils, viewerUserId]);
}

export function chatsToWarm(chats: readonly Chat[], viewerUserId: string, count: number) {
    const byActivity = chats
        .filter((chat) => chat.kind !== 'channel' || isChannelMember(chat, viewerUserId))
        .sort((left, right) => activityTime(right) - activityTime(left));
    const unread = byActivity.filter((chat) => chat.unreadCount > 0);
    return [...new Set([...unread, ...byActivity.slice(0, count)])];
}

function newestTasks(tasks: readonly WarmTask[], count: number) {
    return [...tasks]
        .sort((left, right) => right.createdAt.localeCompare(left.createdAt))
        .slice(0, count);
}

function activityTime(chat: Chat) {
    return chat.lastActivityAt ? Date.parse(chat.lastActivityAt) : 0;
}

import type { Agent, Chat, ChatUnreadPreview, Task } from '@haus/api';
import type { ServerMember } from '@haus/api/membership';
import { humanDisplayName } from '../servers/human-identity.ts';
import { type TaskState, taskStateOf } from '../tasks/task-state.ts';

export interface CaptainTile {
    agentId: string;
    avatarUrl: string | null;
    dmChatId: string | null;
    name: string;
    presence: CaptainPresence | null;
    unreadCount: number;
}

export type CaptainPresence = 'error' | 'paused' | 'working';

export interface OpenTaskRow {
    chatId: string | null;
    lastActivityAt: string | null;
    shortId: string;
    state: TaskState;
    taskId: string;
    title: string;
    unreadCount: number;
    working: boolean;
}

export interface PersonRow {
    avatarUrl: string | null;
    chatId: string;
    name: string;
    unreadCount: number;
}

export type CaptainSource = Pick<Agent, 'availability' | 'avatarUrl' | 'displayName' | 'id'> & {
    wakePause?: Agent['wakePause'];
};
export type MemberSource = Pick<ServerMember, 'avatarUrl' | 'displayName' | 'userId'>;
export interface TaskUnread {
    unreadCount: number;
}

export function captainTile(agent: CaptainSource, dm: { id: string; unreadCount: number } | null) {
    return {
        agentId: agent.id,
        avatarUrl: agent.avatarUrl,
        dmChatId: dm?.id ?? null,
        name: agent.displayName,
        presence: captainPresence(agent),
        unreadCount: dm?.unreadCount ?? 0,
    } satisfies CaptainTile;
}

function captainPresence(agent: CaptainSource) {
    if (agent.availability === 'working' || agent.availability === 'error') {
        return agent.availability;
    }
    return agent.wakePause ? ('paused' as const) : null;
}

export function agentDm(chats: readonly Chat[], agentId: string) {
    const dm = chats.find((chat) => chat.kind === 'captain' && chat.peerAgentId === agentId);
    return dm ? { id: dm.id, unreadCount: dm.unreadCount } : null;
}

export function taskUnread(preview: ChatUnreadPreview | undefined) {
    return {
        unreadCount: preview ? preview.messages.length + preview.earlierUnreadCount : 0,
    } satisfies TaskUnread;
}

export function openTaskRow({
    task,
    unread,
}: {
    task: Pick<
        Task,
        | 'activity'
        | 'archivedAt'
        | 'chatId'
        | 'createdAt'
        | 'id'
        | 'lastActivityAt'
        | 'shortId'
        | 'title'
    >;
    unread: TaskUnread;
}) {
    return {
        chatId: task.chatId,
        lastActivityAt: task.lastActivityAt ?? task.createdAt,
        shortId: task.shortId,
        state: taskStateOf(task),
        taskId: task.id,
        title: task.title,
        unreadCount: unread.unreadCount,
        working: task.activity === 'working',
    } satisfies OpenTaskRow;
}

export function personRow(
    chat: Pick<Chat, 'id' | 'peerUserId' | 'unreadCount'>,
    member: MemberSource | undefined
) {
    const peerUserId = chat.peerUserId ?? '';
    return {
        avatarUrl: member?.avatarUrl ?? null,
        chatId: chat.id,
        name: humanDisplayName(member ?? { displayName: null, userId: peerUserId }),
        unreadCount: chat.unreadCount,
    } satisfies PersonRow;
}

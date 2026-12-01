import type { Chat, Task } from '@haus/api';

export interface OpenTaskSlot {
    chatId: string | null;
    shortId: string;
    taskId: string;
}

export interface CapySidebarLayout {
    agentDmChatIds: Readonly<Record<string, string>>;
    agentIds: readonly string[];
    openTasks: readonly OpenTaskSlot[];
    personChatIds: readonly string[];
    projectIds: readonly string[];
    teamRoomId: string | null;
}

export type CapySidebarSection =
    | {
          agentDmChatIds: Readonly<Record<string, string>>;
          agentIds: readonly string[];
          kind: 'captains';
      }
    | { chatIds: readonly string[]; kind: 'projects'; teamRoomId: string | null }
    | { kind: 'open-tasks'; tasks: readonly OpenTaskSlot[] }
    | { chatIds: readonly string[]; kind: 'people' };

export interface CapySidebarSources {
    agentIds: readonly string[];
    chats: readonly Chat[];
    openTasks: readonly Task[];
}

export function buildCapySidebar(sources: CapySidebarSources) {
    return capySidebarSections({
        agentDmChatIds: agentDmChatIds(sources.chats),
        agentIds: sources.agentIds,
        openTasks: sortedOpenTaskSlots(sources.openTasks),
        personChatIds: personChatIds(sources.chats),
        projectIds: projectIds(sources.chats),
        teamRoomId: teamRoomId(sources.chats),
    });
}

export function capySidebarSections(layout: CapySidebarLayout) {
    const sections: CapySidebarSection[] = [
        { agentDmChatIds: layout.agentDmChatIds, agentIds: layout.agentIds, kind: 'captains' },
        { chatIds: layout.projectIds, kind: 'projects', teamRoomId: layout.teamRoomId },
        ...(layout.openTasks.length > 0
            ? [{ kind: 'open-tasks' as const, tasks: layout.openTasks }]
            : []),
        ...(layout.personChatIds.length > 0
            ? [{ chatIds: layout.personChatIds, kind: 'people' as const }]
            : []),
    ];
    return sections;
}

export function projectIds(chats: readonly Chat[]) {
    return chats.filter((chat) => chat.kind === 'channel' && !chat.isAll).map((chat) => chat.id);
}

export function teamRoomId(chats: readonly Chat[]) {
    return chats.find((chat) => chat.kind === 'channel' && chat.isAll)?.id ?? null;
}

export function personChatIds(chats: readonly Chat[]) {
    return chats
        .filter((chat) => chat.kind === 'dm' && !chat.peerAgentId && chat.peerUserId)
        .map((chat) => chat.id);
}

export function agentDmChatIds(chats: readonly Chat[]) {
    const byAgent: Record<string, string> = {};
    for (const chat of chats) {
        if (chat.kind === 'captain' && chat.peerAgentId && !(chat.peerAgentId in byAgent)) {
            byAgent[chat.peerAgentId] = chat.id;
        }
    }
    return byAgent;
}

export function sortedOpenTaskSlots(tasks: readonly Task[]) {
    return tasks
        .filter((task) => task.archivedAt === null)
        .sort(
            (a, b) =>
                Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
                a.shortId.localeCompare(b.shortId)
        )
        .map((task) => ({ chatId: task.chatId, shortId: task.shortId, taskId: task.id }));
}

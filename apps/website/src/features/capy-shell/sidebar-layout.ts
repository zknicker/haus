import type { Chat, TaskListItem } from '@haus/api';
import { isReadyToReview } from '../tasks/task-progress.ts';

export interface OpenTaskSlot {
    rails?: readonly boolean[];
    descendants?: number;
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
    | { chatIds: readonly string[]; kind: 'projects'; teamRoomId: string | null }
    | {
          agentDmChatIds: Readonly<Record<string, string>>;
          agentIds: readonly string[];
          kind: 'captains';
      }
    | { kind: 'open-tasks'; tasks: readonly OpenTaskSlot[] }
    | { chatIds: readonly string[]; kind: 'people' };

export interface CapySidebarSources {
    agentIds: readonly string[];
    chats: readonly Chat[];
    openTasks: readonly TaskListItem[];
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
        { chatIds: layout.projectIds, kind: 'projects', teamRoomId: layout.teamRoomId },
        { agentDmChatIds: layout.agentDmChatIds, agentIds: layout.agentIds, kind: 'captains' },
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

export function sortedOpenTaskSlots(tasks: readonly TaskListItem[]) {
    const ordered = tasks
        .filter((task) => task.archivedAt === null)
        .sort(
            (a, b) =>
                Number(isReadyToReview(b)) - Number(isReadyToReview(a)) ||
                Date.parse(b.createdAt) - Date.parse(a.createdAt) ||
                a.shortId.localeCompare(b.shortId)
        );
    const active = new Set(ordered.map((task) => task.id));
    const groups = new Map<string | null, TaskListItem[]>();
    for (const task of ordered) {
        const parent = task.parentTask?.id;
        const key = parent && active.has(parent) ? parent : null;
        const siblings = groups.get(key) ?? [];
        siblings.push(task);
        groups.set(key, siblings);
    }

    const slots: OpenTaskSlot[] = [];
    function append(parent: string | null, rails: readonly boolean[]) {
        const siblings = groups.get(parent) ?? [];
        for (const [index, task] of siblings.entries()) {
            const branch = parent === null ? [] : [...rails, index < siblings.length - 1];
            const slot: OpenTaskSlot = {
                chatId: task.chatId,
                shortId: task.shortId,
                taskId: task.id,
            };
            if (branch.length) {
                slot.rails = branch;
            }
            slots.push(slot);
            if (groups.has(task.id)) {
                const start = slots.length;
                append(task.id, branch);
                slot.descendants = slots.length - start;
            }
        }
    }
    append(null, []);
    return slots;
}

import type { Chat, TaskListItem } from '@haus/api';
import { isChannelMember } from '../../lib/channel-membership.ts';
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
    channelIds: readonly string[];
    openTasks: readonly OpenTaskSlot[];
    personChatIds: readonly string[];
}

export type CapySidebarSection =
    | { chatIds: readonly string[]; kind: 'channels' }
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
    viewerUserId: string;
}

export function buildCapySidebar(sources: CapySidebarSources) {
    return capySidebarSections({
        agentDmChatIds: agentDmChatIds(sources.chats),
        agentIds: sources.agentIds,
        channelIds: joinedChannelIds(sources.chats, sources.viewerUserId),
        openTasks: sortedOpenTaskSlots(sources.openTasks),
        personChatIds: personChatIds(sources.chats),
    });
}

export function capySidebarSections(layout: CapySidebarLayout) {
    const sections: CapySidebarSection[] = [
        { agentDmChatIds: layout.agentDmChatIds, agentIds: layout.agentIds, kind: 'captains' },
        { kind: 'open-tasks', tasks: layout.openTasks },
        { chatIds: layout.channelIds, kind: 'channels' },
        ...(layout.personChatIds.length > 0
            ? [{ chatIds: layout.personChatIds, kind: 'people' as const }]
            : []),
    ];
    return sections;
}

export function joinedChannelIds(chats: readonly Chat[], viewerUserId: string) {
    return chats
        .filter((chat) => chat.kind === 'channel' && isChannelMember(chat, viewerUserId))
        .map((chat) => chat.id);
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

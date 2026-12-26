import type { TaskMessagePlace } from '@haus/api';
import { chatsTable } from '../postgres/schema.ts';
import { chatProjectsTable } from './task-chat-project.ts';

export const messagePlaceColumns = {
    chatId: chatsTable.id,
    chatKind: chatsTable.kind,
    chatName: chatsTable.name,
    taskProjectId: chatProjectsTable.id,
    taskProjectName: chatProjectsTable.name,
};

export interface MessagePlaceRow {
    chatId: string;
    chatKind: 'captain' | 'channel' | 'dm' | 'task';
    chatName: null | string;
    taskProjectId: null | string;
    taskProjectName: null | string;
}

export function messagePlaceOf(row: MessagePlaceRow) {
    if (row.chatKind !== 'task') {
        return {
            chatId: row.chatId,
            chatKind: row.chatKind,
            chatName: row.chatKind === 'channel' ? row.chatName : null,
        } satisfies TaskMessagePlace;
    }
    if (!row.taskProjectId) {
        throw new Error(`Task Chat ${row.chatId} has no Project.`);
    }
    return {
        chatId: row.taskProjectId,
        chatKind: 'channel',
        chatName: row.taskProjectName,
    } satisfies TaskMessagePlace;
}

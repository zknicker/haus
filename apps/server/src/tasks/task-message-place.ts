import type { TaskMessagePlace } from '@haus/api';
import { chatsTable } from '../postgres/schema.ts';
import { chatProjectsTable } from './task-chat-project.ts';

export const messagePlaceColumns = {
    chatId: chatsTable.id,
    chatKind: chatsTable.kind,
    chatName: chatsTable.name,
    projectName: chatProjectsTable.name,
};

export interface MessagePlaceRow {
    chatId: string;
    chatKind: 'captain' | 'channel' | 'dm' | 'task';
    chatName: null | string;
    projectName: null | string;
}

export function messagePlaceOf(row: MessagePlaceRow) {
    return {
        chatId: row.chatId,
        chatKind: row.chatKind,
        chatName: placeName(row),
    } satisfies TaskMessagePlace;
}

function placeName(row: MessagePlaceRow) {
    if (row.chatKind === 'channel') {
        return row.chatName;
    }
    return row.chatKind === 'task' ? row.projectName : null;
}

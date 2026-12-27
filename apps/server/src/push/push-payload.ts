import {
    type MessageNotificationReason,
    type PushNotificationConversation,
    type PushNotificationPayload,
    pushAlertBodyMaxLength,
    pushNotificationSenderNameMaxLength,
} from '@haus/api';
import { absoluteAvatarUrlFor } from '../avatars/avatar-url.ts';
import { readStoredAuthor } from '../chats/message-shape.ts';
import { messagePreview } from './message-preview.ts';
import type { PushMessage } from './push-message.ts';

export function buildPushPayload(
    row: PushMessage,
    input: {
        appOrigin: string;
        badge: number | null;
        reason: MessageNotificationReason;
        serverId: string;
    }
) {
    const author = readStoredAuthor(row);
    const conversation = readConversation(row);
    if (!(author && conversation)) {
        return null;
    }
    const name = clampName(author.displayName);
    const place = row.taskId ? conversation.name : `#${conversation.name}`;
    const title = conversation.kind === 'channel' ? `${name} in ${place}` : name;
    return {
        aps: {
            alert: { body: messagePreview(row.content, pushAlertBodyMaxLength), title },
            ...(input.badge === null ? {} : { badge: input.badge }),
            'mutable-content': 1,
            sound: 'default',
            'thread-id': row.conversationChatId,
        },
        chatId: row.chatId,
        conversation,
        conversationChatId: row.conversationChatId,
        messageId: row.messageId,
        reason: input.reason,
        sender: {
            avatarUrl: absoluteAvatarUrlFor(author.avatarId, input.appOrigin),
            id: author.id,
            kind: author.kind,
            name,
        },
        serverId: input.serverId,
        taskId: row.taskId,
        taskShortId: row.taskShortId,
    } satisfies PushNotificationPayload | null;
}

function readConversation(row: PushMessage) {
    if (row.conversationKind === 'dm') {
        return { kind: 'dm', name: null } satisfies PushNotificationConversation | null;
    }
    if (row.conversationKind === 'captain') {
        return (
            row.conversationName ? { kind: 'captain', name: row.conversationName } : null
        ) satisfies PushNotificationConversation | null;
    }
    return (
        row.conversationName ? { kind: 'channel', name: row.conversationName } : null
    ) satisfies PushNotificationConversation | null;
}

export function clampName(name: string) {
    if (name.length <= pushNotificationSenderNameMaxLength) {
        return name;
    }
    let end = 0;
    for (const character of name) {
        if (end + character.length >= pushNotificationSenderNameMaxLength) {
            break;
        }
        end += character.length;
    }
    return `${name.slice(0, end)}…`;
}

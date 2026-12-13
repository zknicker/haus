import {
    type ChatReadEvent,
    type MessageCreatedEvent,
    type MessageNotificationReason,
    messageNotificationReason,
} from '@haus/api';

export interface NotificationApi {
    readonly permission: NotificationPermission;
    new (
        title: string,
        options: { body: string; tag: string }
    ): { onclick: ((event: Event) => void) | null; close(): void };
}

export interface MessageNotificationText {
    body: string;
    path: string;
    title: string;
}

export interface MessageNotifierOptions {
    describe: (
        event: MessageCreatedEvent,
        reason: MessageNotificationReason
    ) => Promise<MessageNotificationText | null>;
    isBackground: () => boolean;
    isEnabled: () => boolean;
    isSubscribed: (chatId: string) => boolean;
    notificationApi: NotificationApi | undefined;
    onOpen: (path: string) => void;
    viewerUserId: () => string | undefined;
}

const rememberedMessages = 500;

export function createMessageNotifier(options: MessageNotifierOptions) {
    const seen = new Set<string>();
    const readThrough = new Map<string, number>();
    const isRead = (event: MessageCreatedEvent) =>
        (readThrough.get(event.chatId) ?? 0) >= event.sequence;

    const notifyReason = (event: MessageCreatedEvent) => {
        if (seen.has(event.messageId)) {
            return null;
        }
        remember(seen, event.messageId);
        const viewerUserId = options.viewerUserId();
        if (isRead(event) || !viewerUserId || !canNotify(options)) {
            return null;
        }
        return messageNotificationReason(event, viewerUserId, {
            subscribed: event.conversationKind === 'captain' && options.isSubscribed(event.chatId),
        });
    };

    return {
        async messageCreated(event: MessageCreatedEvent) {
            const reason = notifyReason(event);
            if (!reason) {
                return;
            }
            const text = await options.describe(event, reason);
            if (text && !isRead(event)) {
                notify(options, event, text);
            }
        },
        chatRead(event: Pick<ChatReadEvent, 'chatId' | 'sequence'>) {
            readThrough.set(
                event.chatId,
                Math.max(readThrough.get(event.chatId) ?? 0, event.sequence)
            );
        },
    };
}

function remember(seen: Set<string>, messageId: string) {
    seen.add(messageId);
    if (seen.size > rememberedMessages) {
        seen.delete(seen.values().next().value as string);
    }
}

function canNotify(options: MessageNotifierOptions) {
    return (
        options.notificationApi !== undefined &&
        options.notificationApi.permission === 'granted' &&
        options.isEnabled() &&
        options.isBackground()
    );
}

function notify(
    options: MessageNotifierOptions,
    event: MessageCreatedEvent,
    text: MessageNotificationText
) {
    const Api = options.notificationApi;
    if (!Api) {
        return;
    }
    const notification = new Api(text.title, { body: text.body, tag: event.chatId });
    notification.onclick = (clicked) => {
        clicked.preventDefault();
        notification.close();
        options.onOpen(text.path);
    };
}

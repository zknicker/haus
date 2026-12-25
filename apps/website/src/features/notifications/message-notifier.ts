import {
    type ChatReadEvent,
    type MessageCreatedEvent,
    type MessageNotificationReason,
    messageNotificationReason,
    type TaskTurnNotificationReason,
    type TaskTurnSettledEvent,
    taskTurnNotificationReason,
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
    describeTaskTurn: (
        event: TaskTurnSettledEvent,
        reason: TaskTurnNotificationReason
    ) => Promise<MessageNotificationText | null>;
    isBackground: () => boolean;
    isEnabled: () => boolean;
    isSubscribed: (chatId: string) => boolean;
    notificationApi: NotificationApi | undefined;
    onOpen: (path: string) => void;
    viewerUserId: () => string | undefined;
}

const rememberedIds = 500;

export function createMessageNotifier(options: MessageNotifierOptions) {
    const seen = new Set<string>();
    const announced = new Set<string>();
    const announcedMidTurn = new Set<string>();
    const readThrough = new Map<string, number>();
    const isRead = (event: { chatId: string; sequence: number }) =>
        (readThrough.get(event.chatId) ?? 0) >= event.sequence;

    const firstSight = (id: string) => {
        const first = !seen.has(id);
        remember(seen, id);
        return first;
    };
    const notifiableViewer = () => (canNotify(options) ? (options.viewerUserId() ?? null) : null);

    const messageReason = (event: MessageCreatedEvent) => {
        const viewerUserId = notifiableViewer();
        if (!firstSight(`${event.messageId}:${event.progress}`) || announced.has(event.messageId)) {
            return null;
        }
        if (isRead(event) || !viewerUserId) {
            return null;
        }
        return messageNotificationReason(event, viewerUserId, {
            subscribed: event.conversationKind === 'captain' && options.isSubscribed(event.chatId),
        });
    };

    const taskTurnReason = (event: TaskTurnSettledEvent) => {
        const viewerUserId = notifiableViewer();
        if (!firstSight(event.runId) || !viewerUserId || isFinishedAndKnown(event)) {
            return null;
        }
        return taskTurnNotificationReason(event, viewerUserId);
    };
    const isFinishedAndRead = (event: TaskTurnSettledEvent) =>
        event.outcome === 'finished' && isRead(event);
    const isFinishedAndKnown = (event: TaskTurnSettledEvent) =>
        event.outcome === 'finished' &&
        (isRead(event) ||
            event.messageIds.some((id) => announced.has(id)) ||
            announcedMidTurn.has(event.messageIds[0] ?? ''));

    return {
        async messageCreated(event: MessageCreatedEvent) {
            const reason = messageReason(event);
            if (!reason) {
                return;
            }
            remember(event.progress ? announcedMidTurn : announced, event.messageId);
            const text = await options.describe(event, reason);
            if (text && !isRead(event)) {
                notify(options, event.chatId, text);
            }
        },
        async taskTurnSettled(event: TaskTurnSettledEvent) {
            const reason = taskTurnReason(event);
            if (!reason) {
                return;
            }
            for (const messageId of event.messageIds) {
                remember(announced, messageId);
            }
            const text = await options.describeTaskTurn(event, reason);
            if (text && !isFinishedAndRead(event)) {
                notify(options, event.chatId, text);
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

function remember(ids: Set<string>, id: string) {
    ids.add(id);
    if (ids.size > rememberedIds) {
        ids.delete(ids.values().next().value as string);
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

function notify(options: MessageNotifierOptions, chatId: string, text: MessageNotificationText) {
    const Api = options.notificationApi;
    if (!Api) {
        return;
    }
    const notification = new Api(text.title, { body: text.body, tag: chatId });
    notification.onclick = (clicked) => {
        clicked.preventDefault();
        notification.close();
        options.onOpen(text.path);
    };
}

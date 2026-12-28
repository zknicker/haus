import type { MessageCreatedEvent, TaskTurnSettledEvent } from '@haus/api';
import { createMessageNotifier, type NotificationApi } from './message-notifier.ts';

interface Shown {
    close: () => void;
    onclick: ((event: Event) => void) | null;
    options: { body: string; tag: string };
    title: string;
}

export const shown: Shown[] = [];
export const described: string[] = [];
export const opened: string[] = [];
export const desktop = {
    background: true,
    enabled: true,
    permission: 'granted' as NotificationPermission,
};

export class FakeNotification {
    static get permission() {
        return desktop.permission;
    }
    onclick: ((event: Event) => void) | null = null;
    options: { body: string; tag: string };
    title: string;
    constructor(title: string, options: { body: string; tag: string }) {
        this.title = title;
        this.options = options;
        shown.push(this);
    }
    close() {}
}

export function resetDesktop() {
    shown.length = 0;
    described.length = 0;
    opened.length = 0;
    Object.assign(desktop, { background: true, enabled: true, permission: 'granted' });
}

export function messageEvent(
    sequence: number,
    chatId: string,
    facts: Partial<
        Pick<
            MessageCreatedEvent,
            | 'authorUserId'
            | 'betweenCaptains'
            | 'conversationKind'
            | 'mentionedUserIds'
            | 'notifiedUserIds'
            | 'progress'
            | 'replyToAuthorUserId'
            | 'taskOriginAuthorUserId'
        >
    > = {}
) {
    return {
        authorUserId: facts.authorUserId ?? null,
        betweenCaptains: facts.betweenCaptains ?? false,
        chatId,
        conversationKind: facts.conversationKind ?? 'channel',
        mentionedUserIds: facts.mentionedUserIds ?? [],
        messageId: `message_${sequence}`,
        notifiedUserIds: facts.notifiedUserIds ?? [],
        progress: facts.progress ?? false,
        replyToAuthorUserId: facts.replyToAuthorUserId ?? null,
        sequence,
        serverId: 'server_one',
        taskId: null,
        taskOriginAuthorUserId: facts.taskOriginAuthorUserId ?? null,
    } satisfies MessageCreatedEvent;
}

export const dm = (sequence: number) =>
    messageEvent(sequence, 'cht_dm', { conversationKind: 'dm' });

export function turnEvent(runId: string, facts: Partial<TaskTurnSettledEvent> = {}) {
    return {
        chatId: 'cht_task',
        messageIds: ['message_4', 'message_3'],
        originMessageId: null,
        outcome: 'finished',
        runId,
        sequence: 4,
        serverId: 'server_one',
        starterUserId: 'usr_ada',
        steererUserId: null,
        taskId: 'tsk_login',
        ...facts,
    } satisfies TaskTurnSettledEvent;
}

export function notifier() {
    return createMessageNotifier({
        describe: async (event, reason) => {
            described.push(event.messageId);
            return { body: `body ${event.messageId}`, path: `/open/${reason}`, title: 'Orbit' };
        },
        describeTaskTurn: async (event, reason) => {
            described.push(event.runId);
            return { body: reason, path: `/task/${event.taskId}`, title: 'Fix login' };
        },
        isBackground: () => desktop.background,
        isEnabled: () => desktop.enabled,
        isSubscribed: (chatId) => chatId === 'cht_captain_subscribed',
        notificationApi: FakeNotification as unknown as NotificationApi,
        onOpen: (path) => opened.push(path),
        viewerUserId: () => 'usr_ada',
    });
}

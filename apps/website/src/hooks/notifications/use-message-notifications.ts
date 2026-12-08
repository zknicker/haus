import type { ChatReadEvent, MessageCreatedEvent, MessageNotificationReason } from '@haus/api';
import * as React from 'react';
import {
    type MessageNotificationNames,
    messageNotificationText,
} from '../../features/notifications/message-notification-text.ts';
import { createMessageNotifier } from '../../features/notifications/message-notifier.ts';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { useAgents } from '../members/use-agents.ts';
import { useChats } from '../servers/use-chats.ts';
import { useHumanDirectory } from '../servers/use-human-directory.ts';
import { useMembers } from '../servers/use-members.ts';
import type { NotificationSurface } from './use-notification-surface.ts';

type Utils = ReturnType<typeof hausTrpc.useUtils>;

export function useMessageNotifications(
    server: { id: string; slug: string },
    surface: NotificationSurface
) {
    const utils = hausTrpc.useUtils();
    const agents = useAgents(server.id);
    const chats = useChats(server.id);
    const members = useMembers(server.id);
    const humans = useHumanDirectory(server.id);
    const latest = React.useRef({
        names: { agents: [], chats: [], humans } as MessageNotificationNames,
        slug: server.slug,
        utils,
        viewerUserId: members.data?.viewerUserId,
    });
    latest.current = {
        names: { agents: agents.data ?? [], chats: chats.data ?? [], humans },
        slug: server.slug,
        utils,
        viewerUserId: members.data?.viewerUserId,
    };

    const serverId = server.id;

    const [notifier] = React.useState(() =>
        createMessageNotifier({
            ...surface,
            describe: (event, reason) => describeMessage(event, reason, latest.current),
            isSubscribed: (chatId) =>
                latest.current.names.chats.find((chat) => chat.id === chatId)?.captainChat
                    ?.subscribed === true,
            viewerUserId: () => latest.current.viewerUserId,
        })
    );

    return React.useMemo(
        () => ({
            onChatRead: (event: ChatReadEvent) => {
                if (event.serverId === serverId) {
                    notifier.chatRead(event);
                }
            },
            onMessageCreated: (event: MessageCreatedEvent) => {
                if (event.serverId !== serverId) {
                    return;
                }
                notifier.messageCreated(event).catch((error: unknown) => {
                    console.warn('[haus] message notification failed', error);
                });
            },
        }),
        [notifier, serverId]
    );
}

async function describeMessage(
    event: MessageCreatedEvent,
    reason: MessageNotificationReason,
    context: {
        names: MessageNotificationNames;
        slug: string;
        utils: Utils;
        viewerUserId: string | undefined;
    }
) {
    const { client } = context.utils;
    const { viewerUserId } = context;
    if (!viewerUserId) {
        return null;
    }
    const page = await client.chat.messages.query({
        aroundMessageId: event.messageId,
        chatId: event.chatId,
        limit: 3,
        serverId: event.serverId,
    });
    const message = page.messages.find((candidate) => candidate.id === event.messageId);
    if (!message) {
        return null;
    }
    return messageNotificationText({
        chatId: event.chatId,
        message,
        names: context.names,
        reason,
        slug: context.slug,
        viewerUserId,
    });
}

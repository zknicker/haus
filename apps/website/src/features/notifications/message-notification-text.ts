import type { Agent, Chat, ChatMessage, MessageNotificationReason } from '@haus/api';
import { messagePreviewLine } from '../chats/message-preview-line.ts';
import { inboxDecisionRoute } from '../decisions/inbox-decision-link.ts';
import type { HumanDirectory } from '../servers/human-identity.ts';
import { serverChatRoute } from '../servers/server-routes.ts';
import type { MessageNotificationText } from './message-notifier.ts';

export interface MessageNotificationNames {
    agents: readonly Agent[];
    chats: readonly Chat[];
    humans: HumanDirectory;
}

export function messageNotificationText(input: {
    chatId: string;
    message: Pick<ChatMessage, 'author' | 'body' | 'content'>;
    names: MessageNotificationNames;
    reason: MessageNotificationReason;
    slug: string;
    viewerUserId: string;
}) {
    const author = messageAuthorName(input.message, input.names);
    const place = messagePlace(input);
    const { body } = input.message;
    const answerable =
        body.kind === 'decision' &&
        body.decision.status === 'open' &&
        body.decision.addresseeUserId === input.viewerUserId;
    return {
        body: messagePreviewLine(input.message.content),
        path: answerable
            ? inboxDecisionRoute(input.slug, body.decision.id)
            : serverChatRoute(input.slug, input.chatId),
        title: place ? `${author} in ${place}` : author,
    } satisfies MessageNotificationText;
}

export function messageAuthorName(
    message: Pick<ChatMessage, 'author'>,
    names: Pick<MessageNotificationNames, 'agents' | 'humans'>
) {
    const author = message.author;
    if (author.kind === 'agent') {
        const agent = names.agents.find((candidate) => candidate.id === author.agentId);
        return (
            agent?.displayName ??
            author.profile?.displayName ??
            `Captain ${author.agentId.slice(-6)}`
        );
    }
    return author.profile?.displayName ?? names.humans.name(author.userId);
}

function messagePlace(input: {
    chatId: string;
    names: Pick<MessageNotificationNames, 'agents' | 'chats'>;
    reason: MessageNotificationReason;
}) {
    if (input.reason === 'dm') {
        return null;
    }
    const chat = input.names.chats.find((candidate) => candidate.id === input.chatId);
    if (chat?.kind === 'captain') {
        return (
            input.names.agents.find((agent) => agent.id === chat.peerAgentId)?.displayName ?? null
        );
    }
    return (chat?.name ? `#${chat.name}` : null) satisfies null | string;
}

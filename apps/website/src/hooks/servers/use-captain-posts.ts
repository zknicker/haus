import type { MessageChannelPost } from '@haus/api';
import * as React from 'react';
import type { ChatMessageEntity } from './chat-message-entities.ts';
import type { ChatMessageLayout } from './chat-message-layout.ts';
import { useMessageEntityFacts } from './use-message-entity-facts.ts';

export type CaptainPost = MessageChannelPost & {
    captain: NonNullable<MessageChannelPost['captain']>;
};

const noEntries: readonly ChatMessageLayout[] = [];

export function useCaptainPosts(entries: readonly ChatMessageLayout[], enabled: boolean) {
    const byMessage = useMessageEntityFacts(enabled ? entries : noEntries, readPosts);
    return React.useMemo(() => [...byMessage.values()].flat().filter(isCaptainPost), [byMessage]);
}

function readPosts({ message }: ChatMessageEntity) {
    return message.channelPosts.length > 0 ? message.channelPosts : undefined;
}

export function isCaptainPost(post: MessageChannelPost): post is CaptainPost {
    return post.captain !== undefined;
}

import * as React from 'react';
import { ChannelPostLinks } from './channel-post-links.tsx';
import { TranscriptMessageBlock } from './chat-transcript-message-block.tsx';
import { ChatTranscriptMessageContent } from './chat-transcript-message.tsx';
import type { TranscriptItem } from './chat-transcript-model.ts';
import { useTranscriptRenderContextOptional } from './chat-transcript-render-context.tsx';
import { InlineReplyMessageSurface } from './inline-reply-action.tsx';
import { isLocalTimelineMessageMetadata } from './local-timeline-message.ts';

interface UserTurnItemProps {
    from: 'assistant' | 'user';
    item: TranscriptItem;
}

export const UserTurnItem = React.memo(function UserTurnItem({ from, item }: UserTurnItemProps) {
    return <UserTurnItemView from={from} item={item} />;
}, sameUserTurnItem);

function sameUserTurnItem(previous: UserTurnItemProps, next: UserTurnItemProps) {
    if (previous.from !== next.from) {
        return false;
    }
    if (previous.item === next.item) {
        return true;
    }
    return (
        previous.item.kind === 'row' &&
        next.item.kind === 'row' &&
        previous.item.row === next.item.row
    );
}

function UserTurnItemView({ from, item }: UserTurnItemProps) {
    const context = useTranscriptRenderContextOptional();

    if (item.kind !== 'row' || item.row.kind !== 'message') {
        return null;
    }

    const message = item.row.message;
    const attachments = context?.renderMessageAttachments?.(message);
    const body = context?.renderMessageContent ? (
        context.renderMessageContent(message)
    ) : (
        <ChatTranscriptMessageContent message={message} textClassName="text-current" />
    );

    if (!body) {
        return null;
    }

    return (
        <InlineReplyMessageSurface row={item.row}>
            <TranscriptMessageBlock
                attachments={attachments}
                data-slot={
                    isLocalTimelineMessageMetadata(message.metadata)
                        ? 'pending-chat-message'
                        : undefined
                }
                from={from}
                messageId={message.id}
            >
                {body}
            </TranscriptMessageBlock>
            {message.channelPosts?.length ? (
                <ChannelPostLinks posts={message.channelPosts} />
            ) : null}
        </InlineReplyMessageSurface>
    );
}

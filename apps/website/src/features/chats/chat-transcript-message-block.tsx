'use client';

import { ChatMessage } from '@heroui-pro/react';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/utils.ts';
import { FoldedBubbleText, useBubbleFolds } from './folded-bubble-text.tsx';
import { IslandFrame } from './island-clearance.tsx';
import { useTurnActionsFor } from './turn-action-island.tsx';
import { useTurnAvatarFor } from './turn-avatar-slot.tsx';

export interface TranscriptMessageBlockProps extends Omit<
    HTMLAttributes<HTMLDivElement>,
    'children'
> {
    attachments?: ReactNode;
    bubble?: boolean;
    children?: ReactNode;
    from: 'user' | 'assistant';
    messageId?: string;
}

export function TranscriptMessageBlock({
    attachments,
    bubble = true,
    children,
    className,
    from,
    messageId,
    ...props
}: TranscriptMessageBlockProps) {
    const hasBody = children !== null && children !== undefined && children !== '';
    const hasAttachments = attachments !== null && attachments !== undefined;

    return (
        <div
            className={cn(
                'flex w-full min-w-0 flex-col gap-1',
                from === 'user' ? 'items-end' : 'items-start',
                hasAttachments && 'gap-(--chat-block-gap) pb-(--chat-block-gap)',
                className
            )}
            data-from={from}
            {...props}
        >
            {hasBody && bubble ? (
                <TranscriptBubble messageId={messageId}>{children}</TranscriptBubble>
            ) : null}
            {hasBody && !bubble ? children : null}
            {hasAttachments ? <ChatMessage.Media>{attachments}</ChatMessage.Media> : null}
        </div>
    );
}

export function TranscriptBubble({
    children,
    messageId,
}: {
    children: ReactNode;
    messageId?: string;
}) {
    const actions = useTurnActionsFor(messageId);
    const avatar = useTurnAvatarFor(messageId);
    const folds = useBubbleFolds();

    return (
        <div className="transcript-bubble-row">
            {avatar ? <div className="transcript-bubble-row__avatar">{avatar}</div> : null}
            <ChatMessage.Bubble className="transcript-bubble">
                <ChatMessage.Content data-selectable-text="">
                    {folds ? <FoldedBubbleText>{children}</FoldedBubbleText> : children}
                </ChatMessage.Content>
            </ChatMessage.Bubble>
            <div className="transcript-bubble-row__actions">
                {actions ? <IslandFrame>{actions}</IslandFrame> : null}
            </div>
        </div>
    );
}

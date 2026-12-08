'use client';

import { ChatMessage } from '@heroui-pro/react';
import type { HTMLAttributes, ReactNode } from 'react';
import { cn } from '../../lib/utils.ts';
import { IslandFrame } from './island-clearance.tsx';
import { useTurnActionsFor } from './turn-action-island.tsx';
import { useTurnAvatarFor } from './turn-avatar-slot.tsx';

export interface TranscriptMessageBlockProps extends Omit<
    HTMLAttributes<HTMLDivElement>,
    'children'
> {
    attachments?: ReactNode;
    /** False when the body lays out its own bubbles (a reply split around visual cards). */
    bubble?: boolean;
    children?: ReactNode;
    from: 'user' | 'assistant';
    messageId?: string;
}

/**
 * One message inside a transcript turn: its prose in a bubble that hugs the
 * text up to a readable measure, then its attachments. An Agent's message
 * sits at the start edge and a person's at the end edge (`data-from`); the
 * turn decides the bubble's fill. Messages appear at full weight the instant
 * they are sent: no entrance motion, and nothing marks a send as unconfirmed.
 */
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

/**
 * A bubble row: the bubble in a track that hugs it up to the bubble measure,
 * and the cell the turn's hover actions open in.
 */
export function TranscriptBubble({
    children,
    messageId,
}: {
    children: ReactNode;
    messageId?: string;
}) {
    const actions = useTurnActionsFor(messageId);
    const avatar = useTurnAvatarFor(messageId);

    return (
        <div className="transcript-bubble-row">
            {avatar ? <div className="transcript-bubble-row__avatar">{avatar}</div> : null}
            <ChatMessage.Bubble className="transcript-bubble">
                <ChatMessage.Content data-selectable-text="">{children}</ChatMessage.Content>
            </ChatMessage.Bubble>
            <div className="transcript-bubble-row__actions">
                {actions ? <IslandFrame>{actions}</IslandFrame> : null}
            </div>
        </div>
    );
}

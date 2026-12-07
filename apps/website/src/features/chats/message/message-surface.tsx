import type * as React from 'react';
import { cn } from '../../../lib/utils.ts';
import { claimVisibleInChat, useShowClaimsInChat } from '../../claims/show-claims-in-chat.ts';
import { TranscriptClaimChip } from '../../claims/transcript-claim-chip.tsx';
import { TaskOriginPreviews } from '../../tasks/preview/task-origin-previews.tsx';
import { MessageCauseLine } from '../automation/message-cause-line.tsx';
import {
    type TranscriptMessageRow,
    useTranscriptRenderContextOptional,
} from '../chat-transcript-render-context.tsx';
import { ReactionPile } from '../reactions/reaction-pile.tsx';
import { MessageContextMenu } from './message-context-menu.tsx';
import { underBubbleRowClassName } from './under-bubble.ts';

export function MessageSurface({
    children,
    onMessageHover,
    row,
}: {
    children: React.ReactNode;
    onMessageHover?: () => void;
    row: TranscriptMessageRow;
}) {
    const context = useTranscriptRenderContextOptional();
    const showClaims = useShowClaimsInChat();
    const flashing = context?.flashMessageId === row.message.id;
    const claim = row.message.claim ?? null;

    return (
        <MessageContextMenu
            className={cn(
                'flex w-full flex-col',
                flashing && 'chat-message-flash',
                context?.replyTargetMessageId === row.message.id && 'chat-reply-target'
            )}
            onMessageHover={onMessageHover}
            row={row}
        >
            {children}
            {row.message.cause ? <MessageCauseLine cause={row.message.cause} /> : null}
            <ReactionPile row={row} />
            {claim && claimVisibleInChat(claim.origin, showClaims) ? (
                <div className={underBubbleRowClassName}>
                    <TranscriptClaimChip row={row} />
                </div>
            ) : null}
            {row.taskPreviews && context?.turnDetails?.serverId ? (
                <TaskOriginPreviews
                    previews={row.taskPreviews}
                    serverId={context.turnDetails.serverId}
                />
            ) : null}
        </MessageContextMenu>
    );
}

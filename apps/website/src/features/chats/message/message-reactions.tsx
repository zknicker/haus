import { ChatMessage } from '@heroui-pro/react';
import { ActionTooltip } from '../chat-action-tooltip.tsx';
import {
    type TranscriptMessageRow,
    useTranscriptRenderContextOptional,
} from '../chat-transcript-render-context.tsx';

export const quickReactionEmoji = ['👍', '❤️', '🎉', '👀', '🔥', '😂'] as const;

// The standard quick reactions offered directly in the hover pill.
const actionBarEmoji = ['👍', '❤️', '😂', '💯'] as const;

/** The quick standard reactions in a message's hover pill. */
export function MessageReactionActions({
    className,
    row,
}: {
    className?: string;
    row: TranscriptMessageRow;
}) {
    const context = useTranscriptRenderContextOptional();
    const toggle = context?.onToggleReaction;

    if (!toggle) {
        return null;
    }

    return actionBarEmoji.map((emoji) => (
        <ActionTooltip key={emoji} label={`React with ${emoji}`}>
            <ChatMessage.Action
                aria-label={`React with ${emoji}`}
                className={className}
                onPress={() =>
                    toggle({
                        emoji,
                        messageId: row.message.id,
                        remove: hasOwnReaction(row, emoji, context?.viewerUserId),
                    })
                }
            >
                {/* Emoji ink doesn't fill its em-box the way the stroke
                            icons fill their viewbox, so it runs a pixel above
                            the 16px icons beside it. */}
                <span className="text-[16px] leading-none">{emoji}</span>
            </ChatMessage.Action>
        </ActionTooltip>
    ));
}

export function hasOwnReaction(row: TranscriptMessageRow, emoji: string, viewerUserId?: string) {
    return (
        viewerUserId !== undefined &&
        (row.message.reactions
            ?.find((reaction) => reaction.emoji === emoji)
            ?.actors.some(({ id }) => id === viewerUserId) ??
            false)
    );
}

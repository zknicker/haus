import { Separator } from '@heroui/react';
import {
    getMessageCopyText,
    type TranscriptRenderContextValue,
} from './chat-transcript-render-context.tsx';
import { InlineReplyAction } from './inline-reply-action.tsx';
import { MessageReactionActions } from './message/message-reactions.tsx';
import type { TranscriptMessageRow } from './transcript-contract.ts';
import {
    TranscriptMessageCopyAction,
    TurnActionIsland,
    turnActionClassName,
} from './turn-action-island.tsx';

export function TurnActions({
    context,
    row,
    timestamp,
}: {
    context: TranscriptRenderContextValue | null;
    row: TranscriptMessageRow | null;
    timestamp: string | null;
}) {
    return (
        <TurnActionIsland timestamp={row?.message.timestamp ?? timestamp}>
            {row ? (
                <>
                    <MessageReactionActions className={turnActionClassName} row={row} />
                    {context?.onToggleReaction ? (
                        <Separator className="mx-0.5 h-4 self-center" orientation="vertical" />
                    ) : null}
                    <TranscriptMessageCopyAction
                        label="Copy"
                        value={getMessageCopyText(context, row.message)}
                    />
                </>
            ) : null}
            <InlineReplyAction className={turnActionClassName} />
        </TurnActionIsland>
    );
}

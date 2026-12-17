import { Separator } from '@heroui/react';
import { formatShortTime } from '../../lib/format.ts';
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
    const time = row?.message.timestamp ?? timestamp;
    const hasBranch = Boolean(row?.taskPreviews?.length && context?.turnDetails?.serverId);
    return (
        <TurnActionIsland timestamp={hasBranch ? null : time}>
            {hasBranch && time ? (
                <time className="text-muted px-1.5 text-xs whitespace-nowrap" dateTime={time}>
                    {formatShortTime(time)}
                </time>
            ) : null}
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

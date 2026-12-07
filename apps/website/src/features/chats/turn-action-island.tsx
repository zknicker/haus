import { ChatMessageActions } from '@heroui-pro/react';
import * as React from 'react';
import { TooltipGroup } from '../../components/ui/tooltip-group.tsx';
import { writeClipboardText } from '../../lib/clipboard.ts';
import { formatShortTime } from '../../lib/format.ts';
import { cn } from '../../lib/utils.ts';
import { ActionTooltip } from './chat-action-tooltip.tsx';

export const turnActionClassName = 'size-[22px] shrink-0 [&_svg]:size-4';

const turnActionsClassName = cn(
    'pointer-events-none z-10 shrink-0 items-center opacity-0 transition-none',
    'group-hover/turn:pointer-events-auto group-hover/turn:opacity-100',
    'has-[[data-focus-visible]]:pointer-events-auto has-[[data-focus-visible]]:opacity-100',
    'has-[[aria-expanded=true]]:pointer-events-auto has-[[aria-expanded=true]]:opacity-100'
);

const pillClassName =
    'bg-overlay shadow-overlay border-separator gap-px rounded-full border p-[3px]';

interface TurnActionsSlotValue {
    anchorMessageId: string;
    island: React.ReactNode;
}

const TurnActionsSlot = React.createContext<TurnActionsSlotValue | null>(null);

export function TurnActionsSlotProvider({
    anchorMessageId,
    children,
    island,
}: {
    anchorMessageId: string | null;
    children: React.ReactNode;
    island: React.ReactNode;
}) {
    const value = React.useMemo(
        () => (anchorMessageId ? { anchorMessageId, island } : null),
        [anchorMessageId, island]
    );

    return <TurnActionsSlot value={value}>{children}</TurnActionsSlot>;
}

export function useTurnActionsFor(messageId: string | undefined) {
    const slot = React.use(TurnActionsSlot);

    return slot && messageId === slot.anchorMessageId ? slot.island : null;
}

export function TurnActionIsland({
    children,
    timestamp,
}: {
    children: React.ReactNode;
    timestamp: string | null;
}) {
    return (
        <>
            <ChatMessageActions
                className={cn(turnActionsClassName, pillClassName)}
                data-turn-actions=""
            >
                <TooltipGroup placement="top">{children}</TooltipGroup>
            </ChatMessageActions>
            {timestamp ? (
                <time
                    className={cn(turnActionsClassName, 'transcript-hover-time text-muted text-xs')}
                    dateTime={timestamp}
                >
                    {formatShortTime(timestamp)}
                </time>
            ) : null}
        </>
    );
}

export function TranscriptMessageCopyAction({
    disabled = false,
    label: readyLabel = 'Copy message',
    value,
}: {
    disabled?: boolean;
    label?: string;
    value: string;
}) {
    const label = disabled ? 'Copy available when complete' : readyLabel;

    return (
        <ActionTooltip label={label}>
            <ChatMessageActions.Copy
                aria-label={label}
                className={turnActionClassName}
                isDisabled={disabled}
                onPress={() => void writeClipboardText(value)}
            />
        </ActionTooltip>
    );
}

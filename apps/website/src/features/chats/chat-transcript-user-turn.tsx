import { ChatMessage } from '@heroui-pro/react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils.ts';
import {
    getLastMessage,
    getLastMessageRow,
    getTranscriptItemKey,
} from './chat-transcript-item-utils.ts';
import type {
    ConversationMessageLayout,
    TranscriptEntry,
    TranscriptItem,
} from './chat-transcript-model.ts';
import {
    type TranscriptRenderContextValue,
    useTranscriptRenderContextOptional,
} from './chat-transcript-render-context.tsx';
import { readTurnContext } from './chat-transcript-turn-context.tsx';
import { transcriptTurnGeometry } from './chat-transcript-turn-geometry.ts';
import { TurnHeader } from './chat-transcript-turn-header.tsx';
import { UserTurnItem } from './chat-transcript-user-turn-item.tsx';
import { InlineReplyHoverProvider, useInlineReplyHoverState } from './inline-reply-action.tsx';
import { useReplyQuote } from './inline-reply-preview.tsx';
import { isLocalTimelineMessageMetadata } from './local-timeline-message.ts';
import type { TranscriptActorProfile } from './transcript-contract.ts';
import { ownerAgentColor, turnTintStyle } from './transcript-turn-tint.ts';
import { TurnActionsSlotProvider } from './turn-action-island.tsx';
import { TurnActions } from './turn-actions.tsx';

type TurnEntry = Extract<TranscriptEntry, { kind: 'turn' }>;

export function UserTurn({
    entry,
    followsAuthor,
    sharesQuote,
    layout,
}: {
    entry: TurnEntry;
    followsAuthor: boolean;
    sharesQuote: boolean;
    layout: ConversationMessageLayout;
}) {
    const context = useTranscriptRenderContextOptional();
    const profile = context?.resolveActorProfile?.(entry.actor) ?? null;
    const self = isViewer(entry, profile, context);
    const inlineReplyHover = useInlineReplyHoverState(entry.items, getLastMessageRow(entry.items));
    const actionsRow = hasPendingMessage(entry.items) ? null : inlineReplyHover.row;
    const { continues } = readTurnContext(entry, followsAuthor);
    const named = Boolean(layout.showHumanIdentity && !self && !continues);
    const reply = useReplyQuote(entry, sharesQuote, {
        name: personName(entry, profile),
        named,
        self,
    });

    return (
        <InlineReplyHoverProvider state={inlineReplyHover}>
            <div
                className={cn(
                    transcriptTurnGeometry.turn,
                    continues && transcriptTurnGeometry.followUp
                )}
                data-bubble-tone={self ? 'self' : 'peer'}
                data-continues={continues}
                data-side="end"
                onMouseLeave={inlineReplyHover.clear}
                style={turnTintStyle(ownerAgentColor(context))}
            >
                {named ? (
                    <PeerName context={context} entry={entry} profile={profile}>
                        {reply.note}
                    </PeerName>
                ) : null}
                <TurnActionsSlotProvider
                    anchorMessageId={actionsRow?.message.id ?? null}
                    island={
                        actionsRow && context?.turnActions !== false ? (
                            <TurnActions
                                context={context}
                                row={actionsRow}
                                timestamp={actionsRow.message.timestamp}
                            />
                        ) : null
                    }
                >
                    <>
                        {reply.quote}
                        <ChatMessage.User>
                            {entry.items.map((item) => (
                                <UserTurnItem
                                    from="user"
                                    item={item}
                                    key={getTranscriptItemKey(item)}
                                />
                            ))}
                        </ChatMessage.User>
                    </>
                </TurnActionsSlotProvider>
            </div>
        </InlineReplyHoverProvider>
    );
}

function PeerName({
    children,
    context,
    entry,
    profile,
}: {
    children: ReactNode;
    context: TranscriptRenderContextValue | null;
    entry: TurnEntry;
    profile: TranscriptActorProfile | null;
}) {
    const onActorClick = profile?.deleted ? undefined : context?.onActorClick;

    return (
        <TurnHeader
            deleted={profile?.deleted}
            displayName={personName(entry, profile)}
            onClick={entry.actor && onActorClick ? () => onActorClick(entry.actor) : undefined}
        >
            {children}
        </TurnHeader>
    );
}

function hasPendingMessage(items: readonly TranscriptItem[]) {
    return items.some(
        (item) =>
            item.kind === 'row' &&
            item.row.kind === 'message' &&
            isLocalTimelineMessageMetadata(item.row.message.metadata)
    );
}

function personName(entry: TurnEntry, profile: TranscriptActorProfile | null) {
    return profile?.name ?? getLastMessage(entry.items)?.sender ?? 'Someone';
}

function isViewer(
    entry: TurnEntry,
    profile: TranscriptActorProfile | null,
    context: TranscriptRenderContextValue | null
) {
    if (profile) {
        return profile.isSelf;
    }

    return entry.actor?.kind === 'participant' && entry.actor.id === context?.viewerUserId;
}

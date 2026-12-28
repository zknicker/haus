import { ChatMessage } from '@heroui-pro/react';
import type { ReactNode } from 'react';
import { cn } from '../../lib/utils.ts';
import { AgentTurnProfileAvatar, TurnAvatarSlot } from './agent-turn-avatar.tsx';
import { AgentTurnDetails, useTurnDetails } from './agent-turn-details.tsx';
import { readAgentTurnState } from './agent-turn-state.ts';
import { MessageCauseAvatarBadge } from './automation/message-cause-line.tsx';
import { AgentTurnSegment, isTurnStatusItem } from './chat-transcript-agent-segments.tsx';
import { getLastMessageRow, groupAgentItems } from './chat-transcript-item-utils.ts';
import type { ConversationMessageLayout, TranscriptEntry } from './chat-transcript-model.ts';
import {
    type TranscriptRenderContextValue,
    useTranscriptRenderContext,
} from './chat-transcript-render-context.tsx';
import type { SessionNoticeRow } from './chat-transcript-row-model.ts';
import { readTurnContext } from './chat-transcript-turn-context.tsx';
import { transcriptTurnGeometry } from './chat-transcript-turn-geometry.ts';
import { resolveMentionAgentId, TurnHeader } from './chat-transcript-turn-header.tsx';
import { BubbleFold } from './folded-bubble-text.tsx';
import { InlineReplyHoverProvider, useInlineReplyHoverState } from './inline-reply-action.tsx';
import { useReplyQuote } from './inline-reply-preview.tsx';
import { MessageContextActionsProvider } from './message/message-context-actions.tsx';
import { filterPaneSegments } from './pane-segments.ts';
import { SentFromNote } from './sent-from-note.tsx';
import type {
    TranscriptActiveReply,
    TranscriptActorProfile,
    TranscriptMessageRow,
} from './transcript-contract.ts';
import { agentTurnTintStyle } from './transcript-turn-tint.ts';
import { TurnActionsSlotProvider } from './turn-action-island.tsx';
import { TurnActions } from './turn-actions.tsx';
import { TurnAvatarSlotProvider } from './turn-avatar-slot.tsx';

type TurnEntry = Extract<TranscriptEntry, { kind: 'turn' }>;

export function AgentTurn({
    activeReply,
    chatId,
    currentSessionKey,
    defaultOpenWorkGroups,
    entry,
    followsAuthor,
    sharesQuote,
    layout,
    sessionNotice = null,
    turnStartedAt,
}: {
    activeReply: TranscriptActiveReply | null;
    chatId?: string;
    currentSessionKey?: string | null;
    defaultOpenWorkGroups: boolean;
    entry: TurnEntry;
    followsAuthor: boolean;
    sharesQuote: boolean;
    layout: ConversationMessageLayout;
    sessionNotice?: SessionNoticeRow | null;
    turnStartedAt?: string | null;
}) {
    const context = useTranscriptRenderContext();
    const profile = context.resolveActorProfile?.(entry.actor) ?? null;
    const lastMessageRow = getLastMessageRow(entry.items);
    const displayName = agentDisplayName(profile, lastMessageRow);
    const { cause, continues } = readTurnContext(entry, followsAuthor);
    const profileAvatar = (
        <AgentTurnProfileAvatar
            actorId={entry.actor?.id ?? null}
            chatId={chatId}
            displayName={displayName}
            openAgentProfile={context.openAgentProfile}
            profile={profile}
            serverId={context.turnDetails?.serverId}
        />
    );
    const avatar = cause ? (
        <MessageCauseAvatarBadge cause={cause}>{profileAvatar}</MessageCauseAvatarBadge>
    ) : (
        profileAvatar
    );
    const look = readTurnLook(layout, entry, context, continues);
    const reply = useReplyQuote(entry, sharesQuote, {
        name: displayName,
        named: look.showName,
        self: false,
    });
    const segments = filterPaneSegments(groupAgentItems(entry.items), context.repliedRunIds);
    const state = readAgentTurnState(entry.items, activeReply, lastMessageRow);
    const inlineReplyHover = useInlineReplyHoverState(entry.items, lastMessageRow);
    const details = useTurnDetails();

    if (segments.every((segment) => segment.kind === 'item' && isTurnStatusItem(segment.item))) {
        return null;
    }

    const avatarBubbleId = firstBubbleMessageId(segments);
    const island =
        context.turnActions === false ? null : (
            <TurnActions context={context} row={inlineReplyHover.row} timestamp={entry.timestamp} />
        );

    return (
        <MessageContextActionsProvider
            onViewTurnDetails={details.open}
            sessionNotice={sessionNotice}
        >
            <InlineReplyHoverProvider state={inlineReplyHover}>
                <div
                    className={cn(
                        transcriptTurnGeometry.turn,
                        continues && transcriptTurnGeometry.followUp
                    )}
                    data-bubble-tone={look.tone}
                    data-continues={continues}
                    data-side="start"
                    onMouseLeave={inlineReplyHover.clear}
                    style={agentTurnTintStyle(profile?.color)}
                >
                    {look.showName ? (
                        <AgentName
                            aside={look.tone === 'aside'}
                            context={context}
                            entry={entry}
                            name={displayName}
                            profile={profile}
                        >
                            {reply.note}
                        </AgentName>
                    ) : null}
                    {context.renderTurnLead?.(entry, { continues })}
                    <TurnActionsSlotProvider
                        anchorMessageId={inlineReplyHover.row?.message.id ?? null}
                        island={island}
                    >
                        <>
                            {reply.quote}
                            <TurnAvatarSlotProvider
                                avatar={look.showAvatar ? avatar : null}
                                messageId={avatarBubbleId}
                            >
                                <ChatMessage.Assistant>
                                    <AvatarCell
                                        avatar={avatar}
                                        slotted={
                                            look.tone === 'prose' ||
                                            Boolean(avatarBubbleId) ||
                                            continues
                                        }
                                    />
                                    <ChatMessage.Body>
                                        <BubbleFold value={look.tone === 'aside'}>
                                            {segments.map((segment, index) => (
                                                <AgentTurnSegment
                                                    chatId={chatId}
                                                    currentSessionKey={currentSessionKey}
                                                    defaultOpenWorkGroups={defaultOpenWorkGroups}
                                                    key={segment.key}
                                                    revealNarration={state.active}
                                                    segment={segment}
                                                    turnActive={
                                                        state.active &&
                                                        index === segments.length - 1
                                                    }
                                                    turnCompletedAt={
                                                        lastMessageRow?.message.timestamp ?? null
                                                    }
                                                    turnStartedAt={turnStartedAt}
                                                    turnStopped={state.stopped}
                                                />
                                            ))}
                                            {lastMessageRow ? null : (
                                                <div className="transcript-turn-actions-fallback">
                                                    {island}
                                                </div>
                                            )}
                                        </BubbleFold>
                                    </ChatMessage.Body>
                                    <AgentTurnDetails
                                        context={context}
                                        details={details}
                                        entry={entry}
                                        name={displayName}
                                        profile={profile}
                                    />
                                </ChatMessage.Assistant>
                            </TurnAvatarSlotProvider>
                        </>
                    </TurnActionsSlotProvider>
                </div>
            </InlineReplyHoverProvider>
        </MessageContextActionsProvider>
    );
}

function readTurnLook(
    layout: ConversationMessageLayout,
    entry: TurnEntry,
    { betweenCaptains, ownerAgentId }: TranscriptRenderContextValue,
    continues: boolean
) {
    const owns = entry.actor?.id === ownerAgentId;
    const prose = layout.agentMessages === 'prose' && owns;
    return {
        showAvatar: !(prose || continues),
        showName: layout.showAgentIdentity && !(prose || continues),
        tone: prose ? 'prose' : betweenCaptains && !owns ? 'aside' : 'agent',
    } as const;
}

function AvatarCell({ avatar, slotted }: { avatar: ReactNode; slotted: boolean }) {
    return slotted ? <TurnAvatarSlot /> : avatar;
}

function AgentName({
    aside,
    children,
    context,
    entry,
    name,
    profile,
}: {
    aside: boolean;
    children?: ReactNode;
    context: TranscriptRenderContextValue;
    entry: TurnEntry;
    name: string;
    profile: TranscriptActorProfile | null;
}) {
    const deleted = profile?.deleted ?? false;
    const canMention = context.canRequestMention && Boolean(context.composerId) && !deleted;

    return (
        <TurnHeader
            composerId={context.composerId}
            deleted={deleted}
            displayName={name}
            mentionAgentId={resolveMentionAgentId(
                entry.actor?.id ?? null,
                profile?.kind,
                canMention
            )}
        >
            {aside ? <SentFromNote entry={entry} /> : children}
        </TurnHeader>
    );
}

function firstBubbleMessageId(segments: ReturnType<typeof filterPaneSegments>) {
    const first = segments[0];

    return first?.kind === 'item' && first.item.kind === 'row' && first.item.row.kind === 'message'
        ? first.item.row.message.id
        : null;
}

function agentDisplayName(
    profile: TranscriptActorProfile | null,
    lastMessageRow: TranscriptMessageRow | null
) {
    return profile?.name ?? lastMessageRow?.message.sender ?? 'Captain';
}

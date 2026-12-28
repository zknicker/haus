import type { ChatMessageEntity } from '@haus/api';
import * as React from 'react';
import type { TranscriptMessage } from './chat-transcript-message.tsx';
import type {
    ConversationMessageLayout,
    TranscriptActor,
    TranscriptTurnEntry,
} from './chat-transcript-model.ts';
import type { TranscriptActorProfile, TranscriptMessageRow } from './transcript-contract.ts';
import type { InlineReplyNavigation } from './transcript-reply-contract.ts';

export type { TranscriptMessageRow } from './transcript-contract.ts';

export function getMessageCopyText(
    context: TranscriptRenderContextValue | null | undefined,
    message: TranscriptMessage
) {
    return context?.messageCopyText?.(message) ?? message.content;
}

export interface TranscriptRenderContextValue {
    betweenCaptains?: boolean;
    canRequestMention: boolean;
    chatId?: string;
    composerId?: string;
    conversationLayout: ConversationMessageLayout;
    currentSessionKey?: string | null;
    defaultOpenWorkGroups: boolean;
    flashMessageId: string | null;
    hiddenCount: number;
    messageCopyText?: (message: TranscriptMessage) => string;
    onActorClick?: (actor: TranscriptActor) => void;
    onOpenInlineReply?: InlineReplyNavigation;
    onSelectInlineReply?: (message: TranscriptMessage) => void;
    onToggleReaction?: (input: { emoji: string; messageId: string; remove: boolean }) => void;
    turnActions?: boolean;
    openAgentProfile?: (agentId: string) => void;
    ownerAgentId?: string;
    projectMessageEntity?: (entity: ChatMessageEntity) => TranscriptMessageRow;
    renderMessageAttachments?: (message: TranscriptMessage) => React.ReactNode;
    renderMessageContent?: (message: TranscriptMessage) => React.ReactNode;
    renderTurnLead?: (entry: TranscriptTurnEntry, turn: { continues: boolean }) => React.ReactNode;
    repliedRunIds: ReadonlySet<string>;
    replyTargetMessageId?: string;
    resolveActorProfile?: (actor: TranscriptActor) => TranscriptActorProfile | null;
    turnDetails?: {
        access: 'journal' | 'summary';
        serverId: string;
    };
    viewerUserId?: string;
}

const TranscriptRenderContext = React.createContext<TranscriptRenderContextValue | null>(null);

export function TranscriptRenderProvider({
    children,
    value,
}: {
    children: React.ReactNode;
    value: TranscriptRenderContextValue;
}) {
    return <TranscriptRenderContext value={value}>{children}</TranscriptRenderContext>;
}

export function useTranscriptRenderContext() {
    const context = React.useContext(TranscriptRenderContext);

    if (!context) {
        throw new Error('Transcript render context is missing.');
    }

    return context;
}

export function useTranscriptRenderContextOptional() {
    return React.useContext(TranscriptRenderContext);
}

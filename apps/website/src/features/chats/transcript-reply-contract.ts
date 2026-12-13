import type { ChatMessageReplyReference } from '@haus/api';

export type TranscriptReplyReference = ChatMessageReplyReference;

export type InlineReplyNavigation = (
    reference: TranscriptReplyReference,
    scrollToMessage?: (id: string) => boolean
) => void;

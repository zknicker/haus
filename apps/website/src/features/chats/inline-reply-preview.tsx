import { ReplyIcon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useMessageScroller } from '../../components/chats/message-scroller.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import type { TranscriptTurnEntry } from './chat-transcript-model.ts';
import { useTranscriptRenderContextOptional } from './chat-transcript-render-context.tsx';
import { messagePreviewLine } from './message-preview-line.ts';
import type { TranscriptReplyReference } from './transcript-reply-contract.ts';

/**
 * Who replied, as the reply's caption reads it: the reply's author, and
 * whether that is the viewer.
 */
export interface ReplyAuthor {
    name: string;
    self: boolean;
}

/**
 * Every reply, wherever its parent sits, opens with a caption and a faded
 * copy of the parent right above its first bubble, Messenger-style. The turn
 * renders it between its name and its message row, so the avatar stays level
 * with the bubble. A follow-up from the same author to the same parent
 * (`sharesQuote`) stacks under the first one's quote instead of repeating it.
 */
export function useReplyQuote(
    entry: TranscriptTurnEntry,
    sharesQuote: boolean,
    author: ReplyAuthor
) {
    const context = useTranscriptRenderContextOptional();
    const { scrollToMessage } = useMessageScroller();
    const first = entry.items.find((item) => item.kind === 'row' && item.row.kind === 'message');
    const message =
        first?.kind === 'row' && first.row.kind === 'message' ? first.row.message : null;
    const reference = message?.reply?.parent ?? null;
    const messageId = message?.id ?? null;
    const onOpen = context?.onOpenInlineReply;
    const viewerUserId = context?.viewerUserId;
    const { name, self } = author;

    return React.useMemo(() => {
        if (sharesQuote || !(messageId && reference && onOpen)) {
            return null;
        }
        const open = () =>
            onOpen(reference, (id) =>
                scrollToMessage(id, { align: 'center', behavior: 'instant' })
            );
        const caption = replyCaption({ name, self }, reference.author, viewerUserId);

        return <InlineReplyQuote caption={caption} onPress={open} reference={reference} />;
    }, [messageId, name, onOpen, reference, scrollToMessage, self, sharesQuote, viewerUserId]);
}

export function InlineReplyQuote({
    caption,
    onPress,
    reference,
}: {
    caption: string;
    onPress: () => void;
    reference: TranscriptReplyReference;
}) {
    const author = replyAuthorName(reference.author);
    const excerpt = replyReferenceExcerpt(reference);

    return (
        <div className="transcript-reply-quote">
            <button className="transcript-reply-quote__caption" onClick={onPress} type="button">
                <Icon aria-hidden="true" icon={ReplyIcon} size={12} strokeWidth={2} />
                {caption}
            </button>
            <button
                aria-label={`Jump to ${author}'s message: ${excerpt}`}
                className="transcript-reply-quote__parent"
                data-inline-reply-preview=""
                onClick={onPress}
                title={excerpt}
                type="button"
            >
                <span className="transcript-reply-quote__excerpt">{excerpt}</span>
            </button>
        </div>
    );
}

export function replyCaption(
    author: ReplyAuthor,
    parent: TranscriptReplyReference['author'],
    viewerUserId: string | undefined
) {
    const parentIsViewer = parent.kind === 'human' && parent.userId === viewerUserId;
    const subject = author.self ? 'You' : author.name;
    const object = parentIsViewer ? (author.self ? 'yourself' : 'you') : replyAuthorName(parent);

    return `${subject} replied to ${object}`;
}

/** A Decision quotes its question, not the Markdown fallback that opens with the mention. */
export function replyReferenceExcerpt(
    reference: Pick<TranscriptReplyReference, 'content' | 'decision'>
) {
    if (reference.decision) {
        return `Decision · ${reference.decision.question}`;
    }
    return messagePreviewLine(reference.content) || 'Attachment';
}

export function replyAuthorName(author: TranscriptReplyReference['author']) {
    if (author.kind === 'agent') {
        return author.profile?.displayName ?? author.agentId;
    }
    return author.profile?.displayName ?? author.userId;
}

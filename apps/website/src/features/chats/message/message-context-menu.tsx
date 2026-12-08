import { ContextMenu } from '@heroui-pro/react';
import { Button, Label, Toolbar, toast } from '@heroui/react';
import {
    Activity01Icon,
    Copy01Icon,
    InformationCircleIcon,
    Link01Icon,
    ReplyIcon,
} from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { useState } from 'react';
import { Icon } from '../../../components/ui/icon.tsx';
import { writeClipboardText } from '../../../lib/clipboard.ts';
import { cn } from '../../../lib/utils.ts';
import {
    getMessageCopyText,
    type TranscriptMessageRow,
    useTranscriptRenderContextOptional,
} from '../chat-transcript-render-context.tsx';
import { isDurableMessageRow } from './durable-message-row.ts';
import { useMessageContextActions } from './message-context-actions.tsx';
import { MessageReactionPicker } from './message-reaction-picker.tsx';
import { hasOwnReaction, quickReactionEmoji } from './message-reactions.tsx';

export function MessageContextMenu({
    children,
    className,
    onMessageHover,
    row,
}: {
    children: React.ReactNode;
    className?: string;
    onMessageHover?: () => void;
    row: TranscriptMessageRow;
}) {
    const context = useTranscriptRenderContextOptional();
    const messageActions = useMessageContextActions();
    const canReply = Boolean(context?.onSelectInlineReply && isDurableMessageRow(row));
    const canReact = Boolean(context?.onToggleReaction && isDurableMessageRow(row));
    const [open, setOpen] = useState(false);
    const [linkUrl, setLinkUrl] = useState<string | null>(null);

    const captureLink = (event: React.SyntheticEvent<HTMLDivElement>) => {
        const anchor = event.target instanceof Element ? event.target.closest('a[href]') : null;
        setLinkUrl(
            anchor instanceof HTMLAnchorElement && event.currentTarget.contains(anchor)
                ? anchor.href
                : null
        );
    };

    const react = (emoji: string) => {
        setOpen(false);
        context?.onToggleReaction?.({
            emoji,
            messageId: row.message.id,
            remove: hasOwnReaction(row, emoji, context?.viewerUserId),
        });
    };

    const onAction = (key: React.Key) => {
        if (key === 'copy-link' && linkUrl) {
            writeClipboardText(linkUrl)
                .then(() => toast.success('Link copied'))
                .catch(() => toast.danger('Could not copy the link'));
            return;
        }
        if (key === 'copy') {
            writeClipboardText(getMessageCopyText(context, row.message))
                .then(() => toast.success('Message copied'))
                .catch(() => toast.danger('Could not copy the message'));
            return;
        }
        if (key === 'reply' && canReply) {
            context?.onSelectInlineReply?.(row.message);
            return;
        }
        if (key === 'details') {
            messageActions?.onViewTurnDetails();
        }
        if (key === 'session') {
            messageActions?.onViewSessionDetails?.();
        }
    };

    return (
        <ContextMenu onOpenChange={setOpen} open={open}>
            <ContextMenu.Trigger
                className={cn('group/message-row relative block min-w-0 rounded-lg', className)}
                data-message-id={row.message.id}
                onContextMenuCapture={captureLink}
                onMouseEnter={onMessageHover}
                onPointerDownCapture={captureLink}
            >
                {children}
            </ContextMenu.Trigger>
            <ContextMenu.Popover>
                {canReact ? (
                    <>
                        <Toolbar
                            aria-label="Add reaction"
                            className="justify-between px-2.5 pt-2.5 pb-0"
                        >
                            {quickReactionEmoji.map((emoji) => (
                                <Button
                                    aria-label={`React with ${emoji}`}
                                    isIconOnly
                                    key={emoji}
                                    onPress={() => react(emoji)}
                                    size="md"
                                    variant={
                                        hasOwnReaction(row, emoji, context?.viewerUserId)
                                            ? 'secondary'
                                            : 'ghost'
                                    }
                                >
                                    <span className="text-[17px] leading-none">{emoji}</span>
                                </Button>
                            ))}
                            <MessageReactionPicker onPick={react} />
                        </Toolbar>
                        <ContextMenu.Separator />
                    </>
                ) : null}
                <ContextMenu.Menu aria-label="Message actions" onAction={onAction}>
                    {linkUrl ? (
                        <ContextMenu.Item id="copy-link" textValue="Copy link">
                            <Icon aria-hidden="true" icon={Link01Icon} size={16} />
                            <Label>Copy link</Label>
                        </ContextMenu.Item>
                    ) : null}
                    <ContextMenu.Item id="copy" textValue="Copy message">
                        <Icon aria-hidden="true" icon={Copy01Icon} size={16} />
                        <Label>Copy message</Label>
                    </ContextMenu.Item>
                    {canReply ? (
                        <ContextMenu.Item id="reply" textValue="Reply">
                            <Icon aria-hidden="true" icon={ReplyIcon} size={16} />
                            <Label>Reply</Label>
                        </ContextMenu.Item>
                    ) : null}
                    {messageActions ? (
                        <ContextMenu.Item id="details" textValue="View turn details">
                            <Icon aria-hidden="true" icon={Activity01Icon} size={16} />
                            <Label>View turn details</Label>
                        </ContextMenu.Item>
                    ) : null}
                    {messageActions?.onViewSessionDetails ? (
                        <ContextMenu.Item id="session" textValue="Session details">
                            <Icon aria-hidden="true" icon={InformationCircleIcon} size={16} />
                            <Label>Session details</Label>
                        </ContextMenu.Item>
                    ) : null}
                </ContextMenu.Menu>
            </ContextMenu.Popover>
        </ContextMenu>
    );
}

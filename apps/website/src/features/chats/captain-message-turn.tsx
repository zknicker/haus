import { Button, Disclosure } from '@heroui/react';
import { ArrowUpRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Link, useParams } from 'react-router-dom';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { cn } from '../../lib/utils.ts';
import { serverChatMessageRoute } from '../servers/server-routes.ts';
import { ActionTooltip } from './chat-action-tooltip.tsx';
import type { TranscriptTurnEntry } from './chat-transcript-model.ts';
import {
    type TranscriptRenderContextValue,
    useTranscriptRenderContext,
} from './chat-transcript-render-context.tsx';
import { transcriptTurnGeometry } from './chat-transcript-turn-geometry.ts';
import { messagePreviewLine } from './message-preview-line.ts';
import { MessageSurface } from './message/message-surface.tsx';
import type { TranscriptMessageRow } from './transcript-contract.ts';

export function isCaptainMessageTurn(
    entry: TranscriptTurnEntry,
    context: Pick<TranscriptRenderContextValue, 'betweenCaptains' | 'ownerAgentId'>
) {
    return (
        context.betweenCaptains === true &&
        entry.actor?.kind === 'agent' &&
        entry.actor.id !== context.ownerAgentId
    );
}

export function CaptainMessageTurn({ entry }: { entry: TranscriptTurnEntry }) {
    const context = useTranscriptRenderContext();
    const profile = context.resolveActorProfile?.(entry.actor) ?? null;
    return (
        <div className={cn(transcriptTurnGeometry.turn, 'gap-1')} data-side="start">
            {entry.items.map((item) =>
                item.kind === 'row' && item.row.kind === 'message' ? (
                    <MessageSurface key={item.row.id} row={item.row}>
                        <CaptainMessage
                            avatarUrl={profile?.avatarUrl ?? null}
                            name={profile?.name ?? item.row.message.sender}
                            row={item.row}
                        />
                    </MessageSurface>
                ) : null
            )}
        </div>
    );
}

function CaptainMessage({
    avatarUrl,
    name,
    row,
}: {
    avatarUrl: string | null;
    name: string;
    row: TranscriptMessageRow;
}) {
    const context = useTranscriptRenderContext();
    const { slug } = useParams();
    const { message } = row;
    return (
        <Disclosure className="captain-message">
            <div className="captain-message__head">
                <Disclosure.Heading className="min-w-0">
                    <Button className="captain-message__trigger" slot="trigger" variant="ghost">
                        <EntityAvatar name={name} size={20} src={avatarUrl} />
                        <span className="shrink-0 font-semibold">{name}</span>
                        <span className="captain-message__preview">
                            {messagePreviewLine(message.content)}
                        </span>
                        <Disclosure.Indicator />
                    </Button>
                </Disclosure.Heading>
                {slug && message.sentFrom ? (
                    <ActionTooltip label={`Open in ${name}’s chat`}>
                        <Link
                            aria-label={`Open in ${name}’s chat`}
                            className="captain-message__origin"
                            to={serverChatMessageRoute(
                                slug,
                                message.sentFrom.chatId,
                                message.sentFrom.messageId
                            )}
                        >
                            <Icon aria-hidden icon={ArrowUpRight01Icon} size={14} />
                        </Link>
                    </ActionTooltip>
                ) : null}
            </div>
            <Disclosure.Content>
                <Disclosure.Body className="captain-message__body">
                    {context.renderMessageContent?.(message)}
                    {context.renderMessageAttachments?.(message)}
                </Disclosure.Body>
            </Disclosure.Content>
        </Disclosure>
    );
}

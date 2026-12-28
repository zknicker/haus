import { Button, Disclosure } from '@heroui/react';
import type * as React from 'react';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import type { CaptainPost } from '../../hooks/servers/use-captain-posts.ts';
import { cn } from '../../lib/utils.ts';
import type { CaptainExchangeEntry } from './captain-exchanges.ts';
import type { TranscriptMessage } from './chat-transcript-message.tsx';
import {
    type TranscriptRenderContextValue,
    useTranscriptRenderContext,
} from './chat-transcript-render-context.tsx';
import { transcriptTurnGeometry } from './chat-transcript-turn-geometry.ts';
import { messagePreviewLine } from './message-preview-line.ts';
import { MessageSurface } from './message/message-surface.tsx';
import type { TranscriptMessageRow } from './transcript-contract.ts';
import { agentTurnTintStyle } from './transcript-turn-tint.ts';

export function CaptainExchangeRow({ entry }: { entry: CaptainExchangeEntry }) {
    const context = useTranscriptRenderContext();
    const { captainId, captainName, sent } = entry.exchange;
    const owner = captainFace(context, context.ownerAgentId ?? '', '');
    const other = captainFace(context, captainId, captainName);
    const lines = [
        ...sent.map((post) => ({ face: owner, message: sentMessage(post, owner), row: null })),
        ...entry.items.flatMap((item) =>
            item.kind === 'row' && item.row.kind === 'message'
                ? [{ face: other, message: item.row.message, row: item.row }]
                : []
        ),
    ].sort((left, right) => left.message.timestamp.localeCompare(right.message.timestamp));
    const latest = lines.at(-1);
    return (
        <div className={cn(transcriptTurnGeometry.turn, 'captain-exchange-row')} data-side="start">
            <Disclosure className="captain-exchange">
                <Disclosure.Heading>
                    <Button className="captain-exchange__trigger" slot="trigger" variant="ghost">
                        <span className="captain-exchange__faces">
                            <EntityAvatar name={owner.name} size={20} src={owner.avatarUrl} />
                            <EntityAvatar name={other.name} size={20} src={other.avatarUrl} />
                        </span>
                        <span className="shrink-0 font-semibold">
                            {owner.name} and {other.name}
                        </span>
                        <span className="captain-exchange__latest">
                            {latest
                                ? messagePreviewLine(latest.message.content) || 'Attachment'
                                : null}
                        </span>
                        <span className="text-muted shrink-0 text-xs">
                            {lines.length === 1 ? '1 message' : `${lines.length} messages`}
                        </span>
                    </Button>
                </Disclosure.Heading>
                <Disclosure.Content>
                    <Disclosure.Body className="captain-exchange__body">
                        {lines.map(({ face, message, row }) => (
                            <ExchangeLine face={face} key={message.id} row={row}>
                                {context.renderMessageContent?.(message) ?? message.content}
                                {row ? context.renderMessageAttachments?.(message) : null}
                            </ExchangeLine>
                        ))}
                    </Disclosure.Body>
                </Disclosure.Content>
            </Disclosure>
        </div>
    );
}

function ExchangeLine({
    children,
    face,
    row,
}: {
    children: React.ReactNode;
    face: CaptainFace;
    row: TranscriptMessageRow | null;
}) {
    const line = (
        <div className="captain-exchange__line" style={agentTurnTintStyle(face.color)}>
            <EntityAvatar name={face.name} size={20} src={face.avatarUrl} />
            <div className="min-w-0 flex-1">
                <div className="captain-exchange__name">{face.name}</div>
                {children}
            </div>
        </div>
    );
    return row ? <MessageSurface row={row}>{line}</MessageSurface> : line;
}

type CaptainFace = ReturnType<typeof captainFace>;

function captainFace(context: TranscriptRenderContextValue, agentId: string, fallback: string) {
    const profile = context.resolveActorProfile?.({ id: agentId, kind: 'agent' });
    return {
        agentId,
        avatarUrl: profile?.avatarUrl ?? null,
        color: profile?.color ?? null,
        name: profile?.name ?? fallback,
    };
}

function sentMessage({ captain, messageId }: CaptainPost, sender: CaptainFace) {
    return {
        content: captain.content,
        id: messageId,
        sender: sender.name,
        senderType: 'agent',
        sourceSessionKey: `hosted:${sender.agentId}`,
        timestamp: captain.createdAt,
    } satisfies TranscriptMessage;
}

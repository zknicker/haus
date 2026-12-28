import { ArrowUpRight01Icon } from '@hugeicons-pro/core-stroke-rounded';
import { Link, useParams } from 'react-router-dom';
import { Icon } from '../../components/ui/icon.tsx';
import { serverChatMessageRoute } from '../servers/server-routes.ts';
import { ActionTooltip } from './chat-action-tooltip.tsx';
import type { TranscriptTurnEntry } from './chat-transcript-model.ts';
import { useTranscriptRenderContext } from './chat-transcript-render-context.tsx';

export function SentFromNote({ entry }: { entry: TranscriptTurnEntry }) {
    const { ownerAgentId, resolveActorProfile } = useTranscriptRenderContext();
    const { slug } = useParams();
    const receiver = ownerAgentId
        ? resolveActorProfile?.({ id: ownerAgentId, kind: 'agent' })
        : null;
    const first = entry.items.find((item) => item.kind === 'row' && item.row.kind === 'message');
    const sentFrom =
        first?.kind === 'row' && first.row.kind === 'message' ? first.row.message.sentFrom : null;
    if (!receiver) {
        return null;
    }
    if (!(slug && sentFrom)) {
        return <span className="text-muted text-xs">to {receiver.name}</span>;
    }
    return (
        <ActionTooltip label="Open where it came from">
            <Link
                className="transcript-reply-note"
                to={serverChatMessageRoute(slug, sentFrom.chatId, sentFrom.messageId)}
            >
                <Icon aria-hidden icon={ArrowUpRight01Icon} size={12} strokeWidth={2} />
                <span className="truncate">to {receiver.name}</span>
            </Link>
        </ActionTooltip>
    );
}

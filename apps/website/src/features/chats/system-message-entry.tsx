import { RelativeTime } from '../../components/time/relative-time.tsx';
import type { TranscriptMessageRow } from './chat-transcript-render-context.tsx';
import { MessageSurface } from './message/message-surface.tsx';

export function SystemMessageEntry({ row }: { row: TranscriptMessageRow }) {
    return (
        <MessageSurface row={row}>
            <p className="text-muted flex w-full min-w-0 items-baseline justify-center gap-2 px-5 py-2 text-sm">
                <span className="min-w-0 truncate" title={row.message.content}>
                    {row.message.content}
                </span>
                <span aria-hidden="true">·</span>
                <span className="shrink-0 text-xs">
                    <RelativeTime value={row.message.timestamp} />
                </span>
            </p>
        </MessageSurface>
    );
}

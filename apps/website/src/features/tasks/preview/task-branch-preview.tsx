import type { TaskPreview } from '@haus/api';
import type { ReactNode } from 'react';
import { RelativeTime } from '../../../components/time/relative-time.tsx';
import { messagePreviewLine } from '../../chats/message-preview-line.ts';
import { TaskModelBadge } from '../task-list-badges.tsx';
import { useModelLabels } from '../use-task-facts.ts';

export function TaskBranchPreview({
    mark,
    model,
    preview,
    serverId,
    status,
    title,
}: {
    mark: ReactNode;
    model: string | null;
    preview: TaskPreview;
    serverId: string;
    status: string;
    title: string;
}) {
    const models = useModelLabels(serverId);
    const reply = preview.agentId
        ? preview.recentMessages
              .filter((message) => message.authorAgentId === preview.agentId)
              .at(-1)
        : null;
    const line = reply && messagePreviewLine(reply.content);
    return (
        <span className="flex min-w-0 flex-col gap-2">
            <span className="haus-hover-card__identity text-muted flex items-center gap-1.5 text-xs">
                {mark}
                Task · {preview.shortId}
                <span className="ms-auto">{status}</span>
            </span>
            <strong className="text-foreground text-base font-semibold wrap-anywhere">
                {title}
            </strong>
            {model || reply ? (
                <span className="text-muted flex flex-wrap items-center gap-2 text-xs">
                    {model ? (
                        <TaskModelBadge label={models.get(model) ?? model} model={model} />
                    ) : null}
                    {reply ? <RelativeTime value={reply.createdAt} /> : null}
                </span>
            ) : null}
            {line && line !== title ? (
                <span className="border-separator text-foreground line-clamp-3 border-t pt-2 text-sm wrap-anywhere">
                    {line}
                </span>
            ) : null}
        </span>
    );
}

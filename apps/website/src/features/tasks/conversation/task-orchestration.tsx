import type { TaskOrigin } from '@haus/api';
import { Link } from '@heroui/react';
import { ArrowUpRight01Icon, BubbleChatIcon } from '@hugeicons-pro/core-stroke-rounded';
import { useNavigate } from 'react-router-dom';
import { Icon } from '../../../components/ui/icon.tsx';
import { useIssueList } from '../../../hooks/issues/use-issue-list.ts';
import { messagePreviewLine } from '../../chats/message-preview-line.ts';
import { useServerContext } from '../../servers/server-context.ts';
import { issueRoute } from '../../servers/server-routes.ts';
import { useTaskOrigin } from '../origin/use-task-origin.ts';

export function TaskOrchestration({
    captainId,
    origin,
    taskId,
}: {
    captainId?: string;
    origin: TaskOrigin | null;
    taskId: string;
}) {
    const { server } = useServerContext();
    const navigate = useNavigate();
    const source = useTaskOrigin(origin);
    const linked = useIssueList(server.id, {}).data?.filter((issue) =>
        issue.taskIds.includes(taskId)
    );
    const issue = captainId && linked?.length === 1 ? linked[0] : undefined;

    if (!(source || linked?.length)) {
        return null;
    }
    return (
        <div className="flex min-w-0 flex-col gap-1">
            <div className="text-muted flex min-w-0 flex-wrap items-center gap-x-2 gap-y-1 text-sm">
                {source ? (
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                        <Icon aria-hidden="true" icon={BubbleChatIcon} size={15} />
                        <span className="truncate">From {source.author.name} in</span>
                    </span>
                ) : null}
                {source ? (
                    <Link
                        aria-label={`Open original message in ${source.place}`}
                        onPress={source.open}
                    >
                        <span className="truncate">{source.place}</span>
                        <Icon aria-hidden="true" icon={ArrowUpRight01Icon} size={14} />
                    </Link>
                ) : null}
                {linked?.map(({ code }) => (
                    <Link key={code} onPress={() => navigate(issueRoute(server.slug, code))}>
                        {code}
                    </Link>
                ))}
            </div>
            {issue ? (
                <div className="max-w-prose">
                    <p className="font-medium [overflow-wrap:anywhere]">{issue.title}</p>
                    {issue.description ? (
                        <p
                            className="line-clamp-3 [overflow-wrap:anywhere]"
                            data-selectable-text=""
                        >
                            {messagePreviewLine(issue.description)}
                        </p>
                    ) : null}
                </div>
            ) : null}
        </div>
    );
}

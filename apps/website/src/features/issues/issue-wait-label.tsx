import type { IssueListItem } from '@haus/api';

const checkTime = new Intl.DateTimeFormat(undefined, {
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
});

export function IssueWaitLabel({
    wait,
    compact,
}: {
    wait: NonNullable<IssueListItem['waiting']>;
    compact?: boolean;
}) {
    const check = checkTime.format(new Date(wait.nextCheckAt));
    return (
        <span className="text-muted flex min-w-0 flex-col gap-0.5 text-xs" title={wait.reason}>
            {!compact && <span className="line-clamp-2 break-words">{wait.reason}</span>}
            <time dateTime={wait.nextCheckAt}>Next check · {check}</time>
        </span>
    );
}

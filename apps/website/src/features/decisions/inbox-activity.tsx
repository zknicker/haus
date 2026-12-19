import type { IssueActivity } from '@haus/api';
import { Button, Card, Link, ListBox, Separator } from '@heroui/react';
import { ArrowLeft01Icon } from '@hugeicons-pro/core-stroke-rounded';
import * as React from 'react';
import { useRelativeNow } from '../../components/time/relative-time.tsx';
import { EntityAvatar } from '../../components/ui/entity-avatar.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { useIssueDetail } from '../../hooks/issues/use-issue-list.ts';
import { useAgentMark } from '../../hooks/members/use-agents.ts';
import { formatRelativeTime } from '../../lib/format.ts';
import { issueStateLabels } from '../issues/issue-state.ts';
import { useServerContext } from '../servers/server-context.ts';
import { issueRoute, taskRoute } from '../servers/server-routes.ts';
import { briefPreview } from '../tasks/conversation/task-brief-text.ts';

export function InboxActivity({
    entries,
    selectedId,
    onSelect,
}: {
    entries: readonly IssueActivity[];
    selectedId: string | null;
    onSelect: (entry: IssueActivity) => void;
}) {
    const now = useRelativeNow();
    if (!entries.length) {
        return null;
    }
    return (
        <section className="flex flex-col gap-1 @max-3xl:order-last @max-3xl:w-full">
            <Separator />
            <h2 className="text-muted mt-3 px-3 text-base font-medium">Issue activity</h2>
            <ListBox
                aria-label="Issue activity"
                selectionMode="single"
                disallowEmptySelection
                selectedKeys={selectedId ? [selectedId] : []}
                onSelectionChange={(keys) => {
                    if (keys === 'all') {
                        return;
                    }
                    const entry = entries.find((item) => keys.has(item.id));
                    if (entry) {
                        onSelect(entry);
                    }
                }}
            >
                {entries.map((item) => (
                    <ListBox.Item
                        key={item.id}
                        id={item.id}
                        textValue={[
                            item.code,
                            activityVerb(item),
                            item.kind === 'move' ? issueStateLabels[item.to] : '',
                            item.title,
                        ]
                            .filter(Boolean)
                            .join(' ')}
                    >
                        {({ isSelected }) => (
                            <>
                                {isSelected ? (
                                    <span
                                        aria-hidden="true"
                                        className="bg-default absolute inset-0 rounded-[inherit]"
                                    />
                                ) : null}
                                <ActivityLine entry={item} now={now} />
                            </>
                        )}
                    </ListBox.Item>
                ))}
            </ListBox>
        </section>
    );
}

export function InboxActivityDetail({
    entry,
    onBack,
}: {
    entry: IssueActivity;
    onBack: () => void;
}) {
    const { server } = useServerContext();
    const { data, error } = useIssueDetail(server.id, entry.code);
    const task = 'task' in entry ? entry.task : null;
    const body = task?.brief || data?.issue.description;
    const now = useRelativeNow();
    return (
        <section aria-label="Issue activity details" className="flex flex-col gap-5">
            <div>
                <Button variant="ghost" onPress={onBack}>
                    <Icon aria-hidden="true" icon={ArrowLeft01Icon} size={16} />
                    <span className="text-base">Back to decisions</span>
                </Button>
            </div>
            <Card>
                <Card.Header>
                    <ActivityLine entry={entry} now={now} />
                </Card.Header>
                <Card.Content>
                    {task ? (
                        <Link href={taskRoute(server.slug, task.shortId)}>
                            <span className="text-base font-semibold wrap-anywhere">
                                {task.title}
                            </span>
                        </Link>
                    ) : null}
                    {body ? <ActivityBrief content={body} /> : null}
                    {entry.kind === 'wait' ? (
                        <p className="text-base">
                            {entry.reason} · Check scheduled for{' '}
                            {new Date(entry.nextCheckAt).toLocaleString()}
                        </p>
                    ) : null}
                    <Separator />
                    <div className="flex items-baseline gap-2 text-base">
                        <Link href={issueRoute(server.slug, entry.code)}>
                            <span className="text-base">{entry.code}</span>
                        </Link>
                        <span className="wrap-anywhere">{data?.issue.title ?? entry.title}</span>
                        {data ? (
                            <span className="text-muted ms-auto shrink-0">
                                {issueStateLabels[data.issue.state.id]}
                            </span>
                        ) : null}
                    </div>
                    {error ? <p role="status">Couldn’t refresh this Issue.</p> : null}
                </Card.Content>
            </Card>
        </section>
    );
}

function ActivityBrief({ content }: { content: string }) {
    const [expanded, setExpanded] = React.useState(false);
    const preview = briefPreview(content);
    return (
        <>
            <p data-selectable-text="" className="text-base wrap-anywhere whitespace-pre-wrap">
                {expanded ? content : (preview ?? content)}
            </p>
            {preview ? (
                <div>
                    <Button
                        aria-expanded={expanded}
                        onPress={() => setExpanded((value) => !value)}
                        variant="tertiary"
                    >
                        <span className="text-base">{expanded ? 'Show less' : 'Full brief'}</span>
                    </Button>
                </div>
            ) : null}
        </>
    );
}

export function activityVerb(entry: IssueActivity) {
    switch (entry.kind) {
        case 'pickup':
            return 'picked up';
        case 'resume':
            return 'resumed';
        case 'link':
            return 'linked a Task to';
        case 'start':
            return 'started a Task on';
        case 'move':
            return 'moved';
        case 'wait':
            return 'paused';
    }
}

function ActivityLine({ entry, now }: { entry: IssueActivity; now: number }) {
    const { server } = useServerContext();
    const agent = useAgentMark(server.id, entry.agentId);
    const name = agent?.displayName ?? 'Captain';
    const age = formatRelativeTime(entry.createdAt, now);
    return (
        <div
            className="relative flex min-w-0 flex-1 items-center gap-3 text-base"
            title={entry.title}
        >
            <EntityAvatar size={20} name={name} src={agent?.avatarUrl ?? null} />
            <span className="min-w-0 flex-1 leading-snug wrap-anywhere">
                <span className="font-medium">
                    {name}
                    {entry.byCrew ? '’s crew' : ''}
                </span>{' '}
                <span className="text-muted">{activityVerb(entry)}</span>{' '}
                <span className="whitespace-nowrap">{entry.code}</span>
                {entry.kind === 'move' ? (
                    <>
                        <span className="text-muted"> to </span>
                        <span className="whitespace-nowrap">{issueStateLabels[entry.to]}</span>
                    </>
                ) : null}
            </span>
            <time
                title={new Date(entry.createdAt).toLocaleString()}
                dateTime={entry.createdAt}
                className="text-muted shrink-0 tabular-nums"
            >
                {age === 'just now' ? 'now' : age.replace(' ago', '')}
            </time>
        </div>
    );
}

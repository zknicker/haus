import type { PullRequestPage as PullRequest } from '@haus/api';
import { EmptyState } from '@heroui-pro/react';
import { Button } from '@heroui/react';
import { Alert02Icon } from '@hugeicons-pro/core-stroke-rounded';
import type * as React from 'react';
import { Icon } from '../../components/ui/icon.tsx';
import { useKnownPullRequest, usePullRequest } from '../../hooks/pull-requests/use-pull-request.ts';
import { useServerContext } from '../servers/server-context.ts';
import { PageColumn } from '../shell/page-column.tsx';
import { openPullRequestInBrowser } from './open-pull-request-in-browser.ts';
import { PullRequestChecks } from './pull-request-checks.tsx';
import { PullRequestComments } from './pull-request-comments.tsx';
import { PullRequestFiles } from './pull-request-files.tsx';
import { PullRequestHeader } from './pull-request-header.tsx';
import { owningTask } from './pull-request-model.ts';
import { PullRequestProse } from './pull-request-prose.tsx';
import { PullRequestStatus } from './pull-request-status.tsx';

interface PullRequestSource {
    number: number;
    repository: string;
}

const unavailableCopy = {
    'no-access': {
        detail: 'GitHub has not given Haus access to it.',
        title: 'Haus can’t reach this repository',
    },
    'not-found': {
        detail: 'GitHub has no pull request at this address.',
        title: 'Haus can’t find this pull request',
    },
} as const;

export function PullRequestPage({ number, repository }: PullRequestSource) {
    const { server } = useServerContext();
    const { data, error, isFetching, refetch } = usePullRequest({
        number,
        repository,
        serverId: server.id,
    });
    if (!data) {
        return error ? (
            <PullRequestMissing
                detail="GitHub did not answer."
                title="Could not load this pull request"
            >
                <Button
                    isPending={isFetching}
                    onPress={() => void refetch()}
                    size="sm"
                    variant="secondary"
                >
                    Try again
                </Button>
            </PullRequestMissing>
        ) : null;
    }
    if (data.kind === 'unavailable') {
        return (
            <PullRequestMissing {...unavailableCopy[data.reason]}>
                <Button
                    onPress={() => openPullRequestInBrowser(githubUrl({ number, repository }))}
                    size="sm"
                    variant="secondary"
                >
                    Open on GitHub
                </Button>
            </PullRequestMissing>
        );
    }
    return <PullRequestContent onCheckAgain={refetch} page={data.page} />;
}

export function PullRequestBandControls(source: PullRequestSource) {
    const { server } = useServerContext();
    const known = useKnownPullRequest({ ...source, serverId: server.id });
    return known?.kind === 'unavailable' ? null : (
        <Button
            onPress={() => openPullRequestInBrowser(githubUrl(source))}
            size="sm"
            variant="ghost"
        >
            Open on GitHub
        </Button>
    );
}

function PullRequestContent({
    onCheckAgain,
    page,
}: {
    onCheckAgain: () => Promise<unknown>;
    page: PullRequest;
}) {
    const task = owningTask(page.tasks);
    return (
        <div className="min-h-0 flex-1 overflow-y-auto" data-page-scroll="">
            <PageColumn className="max-w-4xl">
                <PullRequestHeader page={page} />
                <PullRequestStatus onCheckAgain={onCheckAgain} page={page} task={task} />
                {page.bodyHtml ? <PullRequestProse html={page.bodyHtml} /> : null}
                <PullRequestChecks
                    checks={page.checks}
                    isMissing={page.missing.includes('checks')}
                    task={task}
                    url={page.reading.url}
                />
                <PullRequestComments
                    comments={page.comments}
                    commentsTruncated={page.commentsTruncated}
                    isMissing={page.missing.includes('comments')}
                    task={task}
                />
                <PullRequestFiles
                    files={page.files}
                    filesTruncated={page.filesTruncated}
                    isMissing={page.missing.includes('files')}
                />
            </PageColumn>
        </div>
    );
}

function PullRequestMissing({
    children,
    detail,
    title,
}: {
    children: React.ReactNode;
    detail: string;
    title: string;
}) {
    return (
        <EmptyState>
            <EmptyState.Header>
                <EmptyState.Media variant="icon">
                    <Icon aria-hidden="true" icon={Alert02Icon} />
                </EmptyState.Media>
                <EmptyState.Title>{title}</EmptyState.Title>
                <EmptyState.Description>{detail}</EmptyState.Description>
            </EmptyState.Header>
            <EmptyState.Content>{children}</EmptyState.Content>
        </EmptyState>
    );
}

function githubUrl({ number, repository }: PullRequestSource) {
    return `https://github.com/${repository}/pull/${number}`;
}

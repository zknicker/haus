import type { IssueDetail } from '@haus/api';
import { EmptyState } from '@heroui-pro/react';
import { Alert02Icon } from '@hugeicons-pro/core-stroke-rounded';
import { RelativeTime } from '../../components/time/relative-time.tsx';
import { Icon } from '../../components/ui/icon.tsx';
import { useIssueDetail } from '../../hooks/issues/use-issue-list.ts';
import { useSetIssueSubscription } from '../../hooks/issues/use-issue-mutations.ts';
import { HeaderNotificationButton } from '../page-header/header-notification-button.tsx';
import { useServerContext } from '../servers/server-context.ts';
import { IssueActivity } from './issue-activity.tsx';
import { IssueDescription } from './issue-description.tsx';
import { IssueMenu } from './issue-menu.tsx';
import { IssueProperties } from './issue-properties.tsx';
import { IssueLinkedTasks, IssuePullRequests, IssueSubIssues } from './issue-sections.tsx';

export function IssuePage({ code }: { code: string }) {
    const { server } = useServerContext();
    const { data, error } = useIssueDetail(server.id, code);
    if (!data) {
        return error ? <IssueMissing message={error.message} /> : null;
    }
    return (
        <div className="issue-viewport min-h-0 flex-1 overflow-y-auto">
            <div className="issue-page">
                <IssueHeader detail={data} />
                <aside aria-label="Issue properties" className="issue-sidebar">
                    <h2 className="issue-section__title">Properties</h2>
                    <IssueProperties issue={data.issue} />
                </aside>
                <div className="issue-content">
                    <IssueDescription issue={data.issue} key={data.issue.id} />
                    <IssueLinkedTasks issue={data.issue} />
                    <IssuePullRequests pullRequests={data.pullRequests} />
                    <IssueSubIssues subIssues={data.subIssues} />
                    <IssueActivity detail={data} key={data.issue.id} />
                </div>
            </div>
        </div>
    );
}

export function IssueBandControls({ code }: { code: string }) {
    const { server } = useServerContext();
    const { data } = useIssueDetail(server.id, code);
    if (!data) {
        return null;
    }
    return (
        <>
            <SubscribeButton detail={data} />
            <IssueMenu issue={data.issue} />
        </>
    );
}

function IssueHeader({ detail }: { detail: IssueDetail }) {
    const { issue } = detail;
    return (
        <header className="issue-header">
            <p className="issue-header__meta">
                {issue.code} · opened <RelativeTime value={issue.createdAt} />
            </p>
            <h1 className="issue-header__title">{issue.title}</h1>
        </header>
    );
}

function SubscribeButton({ detail }: { detail: IssueDetail }) {
    const subscription = useSetIssueSubscription();
    const subscribed = subscription.isPending
        ? (subscription.variables?.subscribed ?? detail.subscribed)
        : detail.subscribed;
    return (
        <HeaderNotificationButton
            active={subscribed}
            isPending={subscription.isPending}
            label={subscribed ? 'Unsubscribe from issue' : 'Subscribe to issue'}
            onPress={() =>
                subscription.mutate({
                    issueId: detail.issue.id,
                    serverId: detail.issue.serverId,
                    subscribed: !subscribed,
                })
            }
        />
    );
}

function IssueMissing({ message }: { message: string }) {
    return (
        <EmptyState>
            <EmptyState.Header>
                <EmptyState.Media variant="icon">
                    <Icon aria-hidden="true" icon={Alert02Icon} />
                </EmptyState.Media>
                <EmptyState.Title>Issue unavailable</EmptyState.Title>
                <EmptyState.Description>{message}</EmptyState.Description>
            </EmptyState.Header>
        </EmptyState>
    );
}

import { type Issue, type IssueDetail, type IssueListItem, sameIssueActor } from '@haus/api';
import type { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';

export function issueDetailKeys(
    queryClient: QueryClient,
    serverId: string,
    matches: (detail: IssueDetail) => boolean
) {
    return detailQueries(queryClient, serverId)
        .filter((query) => {
            const detail = query.state.data as IssueDetail | undefined;
            return detail !== undefined && matches(detail);
        })
        .map((query) => query.queryKey);
}

export function detailHoldsIssue(issueId: string) {
    return (detail: IssueDetail) =>
        detail.issue.id === issueId || detail.subIssues.some((sub) => sub.id === issueId);
}

export function writeIssueResult(queryClient: QueryClient, issue: Issue) {
    const fresher = (cached: Issue) => cached.id === issue.id && cached.version <= issue.version;
    for (const query of listQueries(queryClient, issue.serverId)) {
        const list = query.state.data as IssueListItem[] | undefined;
        if (list?.some(fresher)) {
            queryClient.setQueryData<IssueListItem[]>(
                query.queryKey,
                list.map((item) => {
                    if (item.id !== issue.id) {
                        return item;
                    }
                    return item.waiting &&
                        issue.state.type === 'open' &&
                        issue.state.id !== 'backlog' &&
                        sameIssueActor(item.assignee, issue.assignee)
                        ? { ...issue, waiting: item.waiting }
                        : issue;
                })
            );
        }
    }
    for (const query of detailQueries(queryClient, issue.serverId)) {
        const detail = query.state.data as IssueDetail | undefined;
        if (detail && fresher(detail.issue)) {
            queryClient.setQueryData<IssueDetail>(query.queryKey, { ...detail, issue });
        }
    }
}

function listQueries(queryClient: QueryClient, serverId: string) {
    return queryClient
        .getQueryCache()
        .findAll({ queryKey: getQueryKey(hausTrpc.issue.list, { serverId }) });
}

function detailQueries(queryClient: QueryClient, serverId: string) {
    return queryClient
        .getQueryCache()
        .findAll({ queryKey: getQueryKey(hausTrpc.issue.get, { serverId }) });
}

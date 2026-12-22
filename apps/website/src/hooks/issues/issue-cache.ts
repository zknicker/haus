import {
    type Issue,
    type IssueComment,
    type IssueDetail,
    type IssueListItem,
    type IssuePatch,
    issueStateType,
    sameIssueActor,
} from '@haus/api';
import type { QueryClient } from '@tanstack/react-query';
import { getQueryKey } from '@trpc/react-query';
import { hausTrpc } from '../../lib/haus-server.tsx';
import { changeItem, shown } from '../../lib/instant-write.ts';

export type IssueVersion = Pick<Issue, 'id' | 'serverId' | 'version'>;

export function issueDetailKeys(
    queryClient: QueryClient,
    serverId: string,
    matches: (detail: IssueDetail) => boolean
) {
    return queryClient
        .getQueryCache()
        .findAll({ queryKey: getQueryKey(hausTrpc.issue.get, { serverId }) })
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

export function patchedIssueShown(
    { id, serverId }: Omit<IssueVersion, 'version'>,
    patch: IssuePatch
) {
    const { state, ...fields } = patch;
    const now = new Date().toISOString();
    return issueShown(serverId, id, (issue) => {
        if (!state) {
            return { ...issue, ...fields };
        }
        const type = issueStateType(state);
        const closedAt = type === 'closed' ? (issue.closedAt ?? now) : null;
        return { ...issue, ...fields, closedAt, state: { id: state, type } };
    });
}

export function savedIssueShown(saved: Issue) {
    return issueShown(saved.serverId, saved.id, (issue) =>
        issue.version <= saved.version ? saved : issue
    );
}

export function issueDetailShown(
    serverId: string,
    issueId: string,
    change: (detail: IssueDetail) => IssueDetail
) {
    return shown(hausTrpc.issue.get, { serverId }, (detail) =>
        detail.issue.id === issueId ? change(detail) : detail
    );
}

export function commentShown(serverId: string, comment: IssueComment) {
    return issueDetailShown(serverId, comment.issueId, (detail) => {
        if (detail.comments.some(({ id }) => id === comment.id)) {
            return detail;
        }
        const newest = [...detail.comments, ...detail.events].reduce(
            (latest, { createdAt }) => (createdAt > latest ? createdAt : latest),
            comment.createdAt
        );
        return { ...detail, comments: [...detail.comments, { ...comment, createdAt: newest }] };
    });
}

function issueShown(serverId: string, issueId: string, change: (issue: Issue) => Issue) {
    const isIssue = ({ id }: Issue) => id === issueId;
    return [
        shown(hausTrpc.issue.list, { serverId }, (issues) =>
            changeItem(issues, isIssue, (item) => keepWaiting(item, change(item)))
        ),
        issueDetailShown(serverId, issueId, (detail) => ({
            ...detail,
            issue: change(detail.issue),
        })),
        shown(hausTrpc.issue.get, { serverId }, (detail) => {
            const subIssues = changeItem(detail.subIssues, isIssue, change);
            return subIssues === detail.subIssues ? detail : { ...detail, subIssues };
        }),
    ];
}

function keepWaiting({ assignee, waiting }: IssueListItem, issue: Issue) {
    const stillWaiting =
        issue.state.type === 'open' &&
        issue.state.id !== 'backlog' &&
        sameIssueActor(assignee, issue.assignee);
    return { ...issue, waiting: stillWaiting ? waiting : undefined } satisfies IssueListItem;
}

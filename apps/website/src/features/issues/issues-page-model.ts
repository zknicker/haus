import type { Issue, IssuePriority, IssueState } from '@haus/api';
import type { IssueListFilters } from '../../hooks/issues/use-issue-list.ts';
import { issueActorFromKey, unassignedKey } from './issue-actor.ts';
import {
    isIssuePriority,
    isIssueState,
    issueListStateOrder,
    issueStateOrder,
} from './issue-state.ts';

export const issueViews = [
    { id: 'all', label: 'All issues' },
    { id: 'for-you', label: 'Following' },
    { id: 'assigned', label: 'Assigned to me' },
    { id: 'created', label: 'Created by me' },
    { id: 'mentioned', label: 'Mentioned' },
] as const;

export type IssueView = (typeof issueViews)[number]['id'];
export type IssueLayout = 'board' | 'list';

export interface IssuesPageFilters {
    assignee: null | string;
    label: null | string;
    layout: IssueLayout;
    priority: IssuePriority | null;
    project: null | string;
    status: IssueState | null;
    view: IssueView;
}

export const issueFilterNames = ['assignee', 'label', 'priority', 'project', 'status'] as const;

export function readIssuesPageFilters(params: URLSearchParams) {
    const view = params.get('view');
    return {
        assignee: params.get('assignee'),
        label: params.get('label'),
        layout: params.get('layout') === 'list' ? 'list' : 'board',
        priority: parsed(params.get('priority'), isIssuePriority),
        project: params.get('project'),
        status: parsed(params.get('status'), isIssueState),
        view: issueViews.some((entry) => entry.id === view) ? (view as IssueView) : 'all',
    } satisfies IssuesPageFilters;
}

export function isFiltered(filters: IssuesPageFilters) {
    return issueFilterNames.some((name) => filters[name] !== null);
}

export function issueListInput(filters: IssuesPageFilters, viewerUserId: string) {
    const input: IssueListFilters = viewInput(filters, viewerUserId);
    return input;
}

function viewInput(filters: IssuesPageFilters, viewerUserId: string) {
    const viewer = { kind: 'user' as const, userId: viewerUserId };
    const scoped = {
        ...(filters.project ? { projectId: filters.project } : {}),
        ...assigneeFilter(filters),
    };
    switch (filters.view) {
        case 'for-you':
            return { ...scoped, reader: 'subscribed' as const };
        case 'assigned':
            return { ...scoped, assignee: viewer };
        case 'created':
            return { ...scoped, creator: viewer };
        case 'mentioned':
            return { ...scoped, reader: 'mentioned' as const };
        case 'all':
            return scoped;
    }
}

export function filterIssues(
    issues: readonly Issue[],
    filters: Pick<IssuesPageFilters, 'label' | 'priority' | 'status'> & {
        layout?: IssuesPageFilters['layout'];
    }
) {
    const { label, priority, status } = filters;
    return issues.filter(
        (issue) =>
            (label === null || issue.labelIds.includes(label)) &&
            (priority === null || issue.priority === priority) &&
            (status === null
                ? filters.layout === 'board' ||
                  (issue.state.id !== 'done' && issue.state.id !== 'canceled')
                : issue.state.id === status)
    );
}

export interface IssueStateGroup {
    issues: Issue[];
    state: IssueState;
}

export function groupIssuesByState(issues: readonly Issue[]) {
    return issueListStateOrder
        .map((state) => stateGroup(issues, state))
        .filter((group) => group.issues.length > 0);
}

export function issueBoardColumns(issues: readonly Issue[]) {
    return issueStateOrder
        .filter(
            (state) => state !== 'canceled' || issues.some((issue) => issue.state.id === 'canceled')
        )
        .map((state) => stateGroup(issues, state));
}

function stateGroup(issues: readonly Issue[], state: IssueState) {
    const group: IssueStateGroup = {
        issues: issues.filter((issue) => issue.state.id === state),
        state,
    };
    return group;
}

function assigneeFilter(filters: IssuesPageFilters) {
    const actor =
        filters.view === 'assigned' || filters.assignee === null
            ? null
            : filters.assignee === unassignedKey
              ? ('none' as const)
              : issueActorFromKey(filters.assignee);
    return actor ? { assignee: actor } : {};
}

function parsed<T extends string>(value: null | string, accepts: (value: unknown) => value is T) {
    return accepts(value) ? value : null;
}

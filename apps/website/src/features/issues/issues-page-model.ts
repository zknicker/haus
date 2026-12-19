import type { IssueListItem, IssuePriority } from '@haus/api';
import type { IssueListFilters } from '../../hooks/issues/use-issue-list.ts';
import { issueActorFromKey, unassignedKey } from './issue-actor.ts';
import {
    isIssuePriority,
    isIssueLane,
    type IssueLane,
    issueListStateOrder,
    issueLaneOrder,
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
    closed: 'hide' | 'show';
    label: null | string;
    layout: IssueLayout;
    priority: IssuePriority | null;
    project: null | string;
    status: IssueLane | null;
    view: IssueView;
}

export const issueFilterNames = ['assignee', 'label', 'priority', 'project', 'status'] as const;

export function readIssuesPageFilters(params: URLSearchParams) {
    const view = params.get('view');
    const layout = params.get('layout') === 'list' ? 'list' : 'board';
    const closed = params.get('closed');
    return {
        assignee: params.get('assignee'),
        closed:
            closed === 'hide' || closed === 'show' ? closed : layout === 'list' ? 'hide' : 'show',
        label: params.get('label'),
        layout,
        priority: parsed(params.get('priority'), isIssuePriority),
        project: params.get('project'),
        status: parsed(params.get('status'), isIssueLane),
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
    issues: readonly IssueListItem[],
    filters: Pick<IssuesPageFilters, 'closed' | 'label' | 'priority' | 'status'>
) {
    const { closed, label, priority, status } = filters;
    return issues.filter(
        (issue) =>
            (label === null || issue.labelIds.includes(label)) &&
            (priority === null || issue.priority === priority) &&
            (status === null
                ? closed === 'show' || issue.state.type === 'open'
                : issueLane(issue) === status)
    );
}

export function issueLane(issue: IssueListItem) {
    return issue.waiting ? 'waiting' : issue.state.id;
}

export interface IssueStateGroup {
    issues: IssueListItem[];
    state: IssueLane;
}

export function groupIssuesByState(issues: readonly IssueListItem[]) {
    return issueListStateOrder
        .map((state) => stateGroup(issues, state))
        .filter((group) => group.issues.length > 0);
}

export function issueBoardColumns(
    issues: readonly IssueListItem[],
    closed: IssuesPageFilters['closed']
) {
    return issueLaneOrder
        .map((state) => stateGroup(issues, state))
        .filter(
            ({ state, issues: cards }) =>
                cards.length > 0 ||
                (state !== 'waiting' &&
                    state !== 'canceled' &&
                    (state !== 'done' || closed === 'show'))
        );
}

function stateGroup(issues: readonly IssueListItem[], state: IssueLane) {
    const cards = issues.filter((issue) => issueLane(issue) === state);
    if (state === 'waiting') {
        cards.sort((a, b) =>
            a.waiting && b.waiting
                ? Date.parse(a.waiting.nextCheckAt) - Date.parse(b.waiting.nextCheckAt)
                : 0
        );
    }
    return { issues: cards, state } satisfies IssueStateGroup;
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

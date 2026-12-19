import { expect, test } from 'bun:test';
import type { Issue, IssueState } from '@haus/api';
import { issueStateRef } from './issue-state.ts';
import {
    filterIssues,
    groupIssuesByState,
    issueBoardColumns,
    issueListInput,
    readIssuesPageFilters,
} from './issues-page-model.ts';

const viewer = 'usr_ada';
const read = (query: string) => readIssuesPageFilters(new URLSearchParams(query));
const issue = (id: string, state: IssueState, labelIds: string[] = []) =>
    ({ id, labelIds, state: issueStateRef(state) }) as unknown as Issue;

test('waiting Issues appear once and return to their underlying lane when the wait clears', () => {
    const ready = issue('ready', 'todo');
    const busy = issue('busy', 'in_progress');
    const waiting = { nextCheckAt: '2026-12-20T10:00:00Z', reason: 'Report due' };
    const items = [
        ready,
        { ...busy, waiting },
        { ...issue('later', 'todo'), waiting: { ...waiting, nextCheckAt: '2026-12-19T10:00:00Z' } },
    ];
    expect(issueBoardColumns(items, 'hide').map((c) => [c.state, c.issues.length])).toEqual([
        ['backlog', 0],
        ['todo', 1],
        ['in_progress', 0],
        ['waiting', 2],
    ]);
    expect(groupIssuesByState(items).map((g) => g.state)).toEqual(['waiting', 'todo']);
    expect(groupIssuesByState(items)[0]?.issues.map((item) => item.id)).toEqual(['later', 'busy']);
    expect(filterIssues(items, read('status=todo'))).toEqual([ready]);
    expect(filterIssues(items, read('status=waiting'))).toEqual(items.slice(1));
    expect(groupIssuesByState([ready, busy]).map((g) => g.state)).toEqual(['in_progress', 'todo']);
});

test('each tab reads as its own issue.list lens', () => {
    expect(issueListInput(read('view=for-you'), viewer)).toEqual({ reader: 'subscribed' });
    expect(issueListInput(read('view=assigned'), viewer)).toEqual({
        assignee: { kind: 'user', userId: viewer },
    });
    expect(issueListInput(read('view=created'), viewer)).toEqual({
        creator: { kind: 'user', userId: viewer },
    });
    expect(issueListInput(read('view=mentioned'), viewer)).toEqual({ reader: 'mentioned' });
    expect(issueListInput(read('view=all'), viewer)).toEqual({});
    expect(read('view=bogus&layout=grid').view).toBe('all');
    expect(read('').layout).toBe('board');
});

test('Project and assignee filters narrow the read, and the Assigned tab ignores an assignee', () => {
    expect(issueListInput(read('view=all&project=cht_eng&assignee=none'), viewer)).toEqual({
        assignee: 'none',
        projectId: 'cht_eng',
    });
    expect(issueListInput(read('view=all&assignee=captain:agt_orbit'), viewer)).toEqual({
        assignee: { agentId: 'agt_orbit', kind: 'captain' },
    });
    expect(issueListInput(read('view=assigned&assignee=none'), viewer)).toEqual({
        assignee: { kind: 'user', userId: viewer },
    });
});

test('the list groups by state with work in progress first, and the board keeps every column', () => {
    const issues = [issue('a', 'done'), issue('b', 'in_progress', ['lbl_ui']), issue('c', 'todo')];
    expect(groupIssuesByState(issues).map((group) => group.state)).toEqual([
        'in_progress',
        'todo',
        'done',
    ]);
    expect(
        issueBoardColumns(issues, 'show').map((column) => [column.state, column.issues.length])
    ).toEqual([
        ['backlog', 0],
        ['todo', 1],
        ['in_progress', 1],
        ['done', 1],
    ]);
    expect(filterIssues(issues, read('label=lbl_ui')).map((entry) => entry.id)).toEqual(['b']);
});

test('status and priority filter the list in the App, from the URL', () => {
    const filters = read('status=todo&priority=urgent&layout=board');
    expect([filters.status, filters.priority]).toEqual(['todo', 'urgent']);
    expect([read('status=nope').status, read('priority=nope').priority]).toEqual([null, null]);
    const issues = [issue('a', 'done'), issue('c', 'todo')];
    expect(filterIssues(issues, read('status=todo')).map((entry) => entry.id)).toEqual(['c']);
});

test('the list hides closed work until requested and board columns retain it', () => {
    const items = [issue('a', 'done'), issue('b', 'todo'), issue('c', 'canceled')];
    expect(filterIssues(items, read('layout=list'))).toEqual([items[1]]);
    expect(filterIssues(items, read('status=done'))).toEqual([items[0]]);
    expect(filterIssues(items, read('layout=board'))).toEqual(items);
});

test('closed visibility applies across layouts and an explicit status takes precedence', () => {
    const items = [issue('a', 'done'), issue('b', 'todo'), issue('c', 'canceled')];
    const hidden = read('closed=hide');
    const visible = filterIssues(items, hidden);
    expect(visible).toEqual([items[1]]);
    expect(issueBoardColumns(visible, hidden.closed).map(({ state }) => state)).toEqual([
        'backlog',
        'todo',
        'in_progress',
    ]);
    expect(filterIssues(items, read('layout=list&closed=show'))).toEqual(items);
    expect(filterIssues(items, read('layout=list&closed=bogus'))).toEqual(visible);
    expect(filterIssues(items, read('closed=hide&status=canceled'))).toEqual([items[2]]);
    const done = filterIssues(items, read('closed=hide&status=done'));
    expect(
        issueBoardColumns(done, hidden.closed).find(({ state }) => state === 'done')?.issues
    ).toEqual([items[0]]);
});

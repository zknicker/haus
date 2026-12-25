import { expect, test } from 'bun:test';
import type { TaskListItem } from '@haus/api';
import { keepInSidebar } from '../../hooks/tasks/sidebar-idle.ts';
import {
    isReadyToReview,
    pullMark,
    taskMark,
    taskProgress,
    taskPullRequest,
} from './task-progress.ts';

const pr = {
    additions: 40,
    checks: 'passing',
    deletions: 6,
    number: 12,
    repository: 'demo/app',
    review: 'none',
    state: 'open',
} as const;
const idle = {
    activity: 'idle',
    chatId: 'chat',
    createdAt: '2026-01-01T00:00:00Z',
    lastActivityAt: null,
} as const;

test('a settled Task with an open pull request is ready to review, whatever its review says', () => {
    for (const open of [
        pr,
        { ...pr, checks: 'pending' },
        { ...pr, checks: 'none' },
        { ...pr, review: 'approved' },
    ] as const) {
        expect(isReadyToReview({ ...idle, pullStatuses: [open] })).toBe(true);
        expect(taskProgress({ ...idle, pullStatuses: [open] }).group).toBe('ready');
    }
    expect(
        isReadyToReview({ ...idle, pullStatuses: [{ ...pr, number: 11, state: 'draft' }, pr] })
    ).toBe(true);
});

test('a running, waiting or failed Task, and one with no reviewable pull request, is not ready', () => {
    for (const activity of ['working', 'waiting', 'failed'] as const) {
        expect(isReadyToReview({ activity, pullStatuses: [pr] })).toBe(false);
    }
    expect(taskProgress({ activity: 'failed', pullStatuses: [pr] }).group).toBe('attention');
    expect(taskProgress({ activity: 'working', pullStatuses: [pr] }).group).toBe('working');
    for (const pullStatuses of [
        [],
        [{ ...pr, state: 'draft' }],
        [{ ...pr, state: 'merged' }],
        [{ ...pr, checks: 'failing' }],
        [{ ...pr, review: 'changes-requested' }],
        [pr, { ...pr, deploymentFailed: true, state: 'merged' }],
    ] satisfies TaskListItem['pullStatuses'][]) {
        expect(isReadyToReview({ ...idle, pullStatuses })).toBe(false);
    }
});

test('the row names the pull request that needs someone first', () => {
    const failing = { ...pr, checks: 'failing', number: 13 } as const;
    expect(taskPullRequest({ pullStatuses: [pr, failing] })?.number).toBe(13);
    expect(taskPullRequest({ pullStatuses: [{ ...pr, number: 11, state: 'draft' }, pr] })).toBe(pr);
    expect(taskPullRequest({})).toBeNull();
});

test('an open review is ready, but a second failing PR needs attention', () => {
    expect(taskProgress({ ...idle, pullStatuses: [pr] })).toEqual({
        group: 'ready',
        detail: 'PR #12 · Awaiting review',
    });
    expect(
        taskProgress({ ...idle, pullStatuses: [pr, { ...pr, number: 13, checks: 'failing' }] })
    ).toEqual({ group: 'attention', detail: 'PR #13 · Checks failed' });

    expect(taskProgress({ activity: 'failed' })).toEqual({
        group: 'attention',
        detail: 'Run failed',
    });
    expect(
        taskProgress({ ...idle, pullStatuses: [{ ...pr, state: 'merged', checks: 'failing' }] })
            .group
    ).toBe('idle');
});
test('only old idle rows without attention signals leave the sidebar', () => {
    const cutoff = Date.parse('2026-01-02T00:00:00Z');
    expect(keepInSidebar(idle, cutoff, new Set())).toBe(false);
    expect(keepInSidebar(idle, cutoff, new Set(['chat']))).toBe(true);
    expect(keepInSidebar({ ...idle, pullStatuses: [pr] }, cutoff, new Set())).toBe(true);
    expect(keepInSidebar({ ...idle, activity: 'failed' }, cutoff, new Set())).toBe(true);
    expect(
        keepInSidebar({ ...idle, lastActivityAt: '2026-01-03T00:00:00Z' }, cutoff, new Set())
    ).toBe(true);
});

test('a row marks what the Task is doing, then what its pull request needs', () => {
    expect(taskMark({ activity: 'working', pullStatuses: [pr] }).mark).toBe('working');
    expect(taskMark({ activity: 'failed', pullStatuses: [pr] }).mark).toBe('failed');
    expect(taskMark({ ...idle, pullStatuses: [pr] })).toEqual({
        label: 'PR #12 · Awaiting review',
        mark: 'ready',
    });
    expect(taskMark({ ...idle, pullStatuses: [{ ...pr, checks: 'failing' }] }).mark).toBe(
        'attention'
    );
    expect(taskMark({ ...idle, pullStatuses: [{ ...pr, state: 'draft' }] }).mark).toBe('pull');
    expect(taskMark({ ...idle, pullStatuses: [] })).toEqual({ label: 'Idle', mark: 'idle' });
});

test('a pull request under the title carries the mark its sidebar row does', () => {
    expect(pullMark(pr)).toBe('ready');
    expect(pullMark({ ...pr, checks: 'failing' })).toBe('attention');
    expect(pullMark({ ...pr, review: 'changes-requested' })).toBe('attention');
    expect(pullMark({ ...pr, state: 'draft' })).toBe('pull');
    expect(pullMark({ ...pr, checks: 'failing', state: 'merged' })).toBe('pull');
});

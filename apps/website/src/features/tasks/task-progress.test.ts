import { expect, test } from 'bun:test';
import { keepInSidebar } from '../../hooks/tasks/sidebar-idle.ts';
import { taskProgress } from './task-progress.ts';

const pr = {
    checks: 'passing',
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

test('review waits, but a second failing PR needs attention', () => {
    expect(taskProgress({ ...idle, pullStatuses: [pr] })).toEqual({
        group: 'waiting',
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

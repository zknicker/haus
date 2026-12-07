import { expect, test } from 'bun:test';
import type { Task } from '@haus/api';
import { isTaskState, taskStateLabels, taskStateOf, taskStateOrder } from './task-state.ts';
import {
    filterTasks,
    groupTasks,
    readTaskFilters,
    orderTasksForPage,
    readTaskView,
    spansMachines,
    taskAge,
    taskListCode,
    taskListFilters,
    tasksForView,
} from './tasks-page-model.ts';

const task = (
    shortId: string,
    createdAt: string,
    archivedAt: null | string = null,
    followed = true
) => ({ archivedAt, createdAt, followed, shortId }) as unknown as Task;

test('a Task is active or archived, and nothing else passes for a state', () => {
    expect(taskStateOrder.map((state) => taskStateLabels[state])).toEqual(['Active', 'Archived']);
    expect(isTaskState('archived')).toBe(true);
    expect(isTaskState('open')).toBe(false);
    expect(taskStateOf({ archivedAt: null })).toBe('active');
    expect(taskStateOf({ archivedAt: '2026-11-10T00:00:00Z' })).toBe('archived');
});

test('the view tab reads back from the URL into the task.list input', () => {
    expect(readTaskView(new URLSearchParams())).toBe('mine');
    expect(readTaskView(new URLSearchParams('view=all'))).toBe('all');
    expect(readTaskView(new URLSearchParams('view=archived'))).toBe('archived');
    expect(readTaskView(new URLSearchParams('view=done'))).toBe('mine');
    expect(taskListFilters('archived')).toEqual({ archived: true });
    expect(taskListFilters('mine')).toEqual({});
    expect(taskListFilters('all')).toEqual({});
});

test('My tasks keeps the Tasks the reader follows; All keeps every one', () => {
    const tasks = [
        task('aaaa0001', '2026-11-01T00:00:00Z'),
        task('aaaa0002', '2026-11-02T00:00:00Z', null, false),
        task('aaaa0003', '2026-11-03T00:00:00Z', null, false),
    ];
    expect(tasksForView(tasks, 'mine').map((entry) => entry.shortId)).toEqual(['aaaa0001']);
    expect(tasksForView(tasks, 'all').map((entry) => entry.shortId)).toEqual([
        'aaaa0003',
        'aaaa0002',
        'aaaa0001',
    ]);
});

test('the flat list is newest first, by archive time once archived', () => {
    const ordered = orderTasksForPage([
        task('aaaa0001', '2026-11-01T00:00:00Z', '2026-11-10T00:00:00Z'),
        task('aaaa0002', '2026-11-02T00:00:00Z'),
        task('aaaa0003', '2026-11-05T00:00:00Z'),
    ]);
    expect(ordered.map((entry) => entry.shortId)).toEqual(['aaaa0001', 'aaaa0003', 'aaaa0002']);
});

test('Tasks made at the same moment fall back to short id order', () => {
    const at = '2026-11-01T00:00:00Z';
    expect(
        orderTasksForPage([task('bbbb0002', at), task('aaaa0009', at)]).map(
            (entry) => entry.shortId
        )
    ).toEqual(['aaaa0009', 'bbbb0002']);
});

test('a row ages in the largest whole unit', () => {
    const now = Date.parse('2026-11-25T12:00:00Z');
    const age = (createdAt: string) => taskAge({ createdAt }, now);
    expect(age('2026-11-25T11:59:30Z')).toBe('now');
    expect(age('2026-11-25T11:15:00Z')).toBe('45m');
    expect(age('2026-11-25T02:00:00Z')).toBe('10h');
    expect(age('2026-11-22T12:00:00Z')).toBe('3d');
    expect(age('2026-11-04T12:00:00Z')).toBe('3w');
    expect(age('2026-08-25T12:00:00Z')).toBe('3mo');
    expect(age('2024-11-01T12:00:00Z')).toBe('2y');
});

test('active views group by activity in a fixed order and drop empty groups', () => {
    const tasks = [
        { activity: 'idle', id: 'a', needsYou: false },
        { activity: 'failed', id: 'b', needsYou: false },
        { activity: 'idle', id: 'c', needsYou: true },
        { activity: 'working', id: 'd', needsYou: false },
        { activity: 'idle', id: 'e', needsYou: false },
    ] as unknown as Task[];
    const groups = groupTasks(tasks, 'all').map((group) => [
        group.id,
        group.tasks.map((entry) => entry.id),
    ]);
    expect(groups).toEqual([
        ['working', ['d']],
        ['needs-you', ['c']],
        ['idle', ['a', 'e']],
        ['failed', ['b']],
    ]);
    expect(groupTasks([], 'mine')).toEqual([]);
});

test('Archived is one group whatever the activity, and absent when empty', () => {
    const tasks = [
        { activity: 'failed', id: 'a', needsYou: false },
        { activity: 'idle', id: 'b', needsYou: true },
    ] as unknown as Task[];
    expect(groupTasks(tasks, 'archived')).toEqual([{ id: 'archived', tasks }]);
    expect(groupTasks([], 'archived')).toEqual([]);
});

test('a row shows its first linked Issue code and counts the rest, else its own short id', () => {
    const codes = new Map([
        ['tsk_a', ['GEN-1', 'GEN-7', 'GEN-9']],
        ['tsk_c', ['GEN-4']],
    ]);
    expect(taskListCode({ id: 'tsk_a', shortId: 'k3mq7xta' }, codes)).toEqual({
        all: ['GEN-1', 'GEN-7', 'GEN-9'],
        label: 'GEN-1',
        more: ['GEN-7', 'GEN-9'],
    });
    expect(taskListCode({ id: 'tsk_c', shortId: 'm2xq8bta' }, codes)).toEqual({
        all: ['GEN-4'],
        label: 'GEN-4',
        more: [],
    });
    expect(taskListCode({ id: 'tsk_b', shortId: 'p9vz2b4c' }, codes)).toEqual({
        all: [],
        label: 'p9vz2b4c',
        more: [],
    });
});

test('a Machine badge is worth showing only when the rows span Machines', () => {
    expect(spansMachines([{ computerId: 'cmp_1' }, { computerId: 'cmp_1' }])).toBe(false);
    expect(spansMachines([{ computerId: 'cmp_1' }, { computerId: null }])).toBe(false);
    expect(spansMachines([{ computerId: 'cmp_1' }, { computerId: 'cmp_2' }])).toBe(true);
});

test('Captain, Machine, Model and Status filters read from the URL and narrow the list', () => {
    const tasks = [
        {
            activity: 'working',
            captainId: 'agt_a',
            computerId: 'cmp_1',
            id: 'a',
            model: 'm1',
            needsYou: false,
        },
        {
            activity: 'idle',
            captainId: 'agt_b',
            computerId: 'cmp_2',
            id: 'b',
            model: 'm2',
            needsYou: true,
        },
    ] as unknown as Task[];
    const ids = (query: string) =>
        filterTasks(tasks, readTaskFilters(new URLSearchParams(query))).map((task) => task.id);
    expect(ids('')).toEqual(['a', 'b']);
    expect(ids('captain=agt_a')).toEqual(['a']);
    expect(ids('machine=cmp_2')).toEqual(['b']);
    expect(ids('model=m1')).toEqual(['a']);
    expect(ids('status=needs-you')).toEqual(['b']);
    expect(ids('status=idle')).toEqual([]);
});

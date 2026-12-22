import { expect, test } from 'bun:test';
import type { OpenTaskSlot } from './sidebar-layout.ts';
import { neighborTask, visibleTaskRows } from './task-rows.ts';

const slot = (id: string, descendants?: number) =>
    ({
        chatId: null,
        shortId: id,
        taskId: id,
        ...(descendants ? { descendants } : {}),
    }) satisfies OpenTaskSlot;

const slots = [slot('a'), slot('b', 2), slot('b1'), slot('b2'), slot('c')];
const open = visibleTaskRows(slots, new Set());
const folded = visibleTaskRows(slots, new Set(['b']));

test('a folded Task keeps its subtasks out of the visible rows and on its own row', () => {
    expect(open.map((row) => row.task.taskId)).toEqual(['a', 'b', 'b1', 'b2', 'c']);
    expect(folded.map((row) => row.task.taskId)).toEqual(['a', 'b', 'c']);
    expect(folded[1]?.hidden?.map((task) => task.taskId)).toEqual(['b1', 'b2']);
});

test('next and previous follow the rows on screen and wrap at either end', () => {
    expect(neighborTask(open, 'b', 'next')?.taskId).toBe('b1');
    expect(neighborTask(folded, 'b', 'next')?.taskId).toBe('c');
    expect(neighborTask(folded, 'c', 'previous')?.taskId).toBe('b');
    expect(neighborTask(open, 'c', 'next')?.taskId).toBe('a');
    expect(neighborTask(open, 'a', 'previous')?.taskId).toBe('c');
});

test('off a Task, next starts at the top and previous at the bottom', () => {
    expect(neighborTask(open, null, 'next')?.taskId).toBe('a');
    expect(neighborTask(open, 'gone', 'previous')?.taskId).toBe('c');
    expect(neighborTask([], null, 'next')).toBeNull();
});

test('on a folded subtask, the walk continues from the row that hides it', () => {
    expect(neighborTask(folded, 'b2', 'previous')?.taskId).toBe('b');
    expect(neighborTask(folded, 'b2', 'next')?.taskId).toBe('c');
});

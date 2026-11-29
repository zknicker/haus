import { expect, test } from 'bun:test';
import {
    captainTabKey,
    captainTabsSchema,
    closeTaskTab,
    noCaptainTabs,
    openTaskTab,
    selectCaptainTab,
    taskTabGone,
} from './captain-tabs-model.ts';

const first = 'k3mq7xta';
const second = 'p9rt2vwc';
const third = 'h4dn8bze';

test('opening a Task adds its tab once, at the end, and selects it', () => {
    const one = openTaskTab(noCaptainTabs, first);
    expect(one).toEqual({ selected: first, tasks: [first] });
    const two = openTaskTab(one, second);
    expect(two).toEqual({ selected: second, tasks: [first, second] });
    expect(openTaskTab(two, first)).toEqual({ selected: first, tasks: [first, second] });
});

test('the Captain tab is selected by its key, and an unknown key selects it too', () => {
    const tabs = { selected: first, tasks: [first, second] };
    expect(selectCaptainTab(tabs, captainTabKey)).toEqual({ selected: null, tasks: tabs.tasks });
    expect(selectCaptainTab(tabs, second).selected).toBe(second);
    expect(selectCaptainTab(tabs, 'nope').selected).toBeNull();
    expect(selectCaptainTab(tabs, first)).toBe(tabs);
});

test('closing the selected tab selects its right neighbor, then its left, then the Captain', () => {
    const tabs = { selected: second, tasks: [first, second, third] };
    expect(closeTaskTab(tabs, second)).toEqual({ selected: third, tasks: [first, third] });
    expect(closeTaskTab({ ...tabs, selected: third }, third)).toEqual({
        selected: second,
        tasks: [first, second],
    });
    expect(closeTaskTab({ selected: first, tasks: [first] }, first)).toEqual(noCaptainTabs);
});

test('closing a tab that is not selected keeps the selection', () => {
    const tabs = { selected: null, tasks: [first, second] };
    expect(closeTaskTab(tabs, first)).toEqual({ selected: null, tasks: [second] });
    expect(closeTaskTab(tabs, third)).toBe(tabs);
});

test('stored tabs never select a Task tab that is not open', () => {
    expect(captainTabsSchema.safeParse({ selected: first, tasks: [first] }).success).toBe(true);
    expect(captainTabsSchema.safeParse({ selected: second, tasks: [first] }).success).toBe(false);
    expect(captainTabsSchema.safeParse({ selected: null, tasks: ['captain'] }).success).toBe(false);
});

test('a Task tab goes once its Task no longer resolves or is archived', () => {
    expect(taskTabGone({ errorCode: 'NOT_FOUND', task: null })).toBe(true);
    expect(taskTabGone({ errorCode: 'FORBIDDEN', task: null })).toBe(true);
    expect(taskTabGone({ errorCode: null, task: { archivedAt: '2026-11-29T12:00:00.000Z' } })).toBe(
        true
    );
    expect(taskTabGone({ errorCode: null, task: { archivedAt: null } })).toBe(false);
    expect(taskTabGone({ errorCode: null, task: null })).toBe(false);
    expect(taskTabGone({ errorCode: 'INTERNAL_SERVER_ERROR', task: null })).toBe(false);
});

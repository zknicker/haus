import { expect, test } from 'bun:test';
import { app } from '../../test-support/desktop-panes.ts';
import {
    boundHistory,
    currentEntry,
    deltaBeforeRun,
    navigateHistory,
    newHistory,
    pageHistoryLimit,
    savePageStateInHistory,
} from './page-history.ts';
import type { PageHistory, PageLocation } from './panes-model.ts';

function visited(first: string, ...pages: string[]) {
    return pages.reduce<PageHistory>(
        (history, page) => navigateHistory(history, app(page), 'push', page),
        newHistory(app(first), first)
    );
}

const inSettings = (location: PageLocation) =>
    location.kind === 'app' && location.path.includes('/settings');

test('visiting a page after Back drops the pages ahead', () => {
    const back = { ...visited('inbox', 'tasks', 'chats/c1'), index: 0 };
    const history = navigateHistory(back, app('activity'), 'push', 'activity');
    expect(history.entries.map((entry) => entry.key)).toEqual(['inbox', 'activity']);
    expect(currentEntry(history).key).toBe('activity');
});

test('a page keeps its own scroll when it is saved after moving on', () => {
    const history = savePageStateInHistory(visited('tasks', 'chats/c1'), 'tasks', {
        scrollTop: 286,
    });
    expect(history.entries.map((entry) => entry.pageState)).toEqual([{ scrollTop: 286 }, {}]);
});

test('a long history forgets its oldest pages, never the one on screen', () => {
    const pages = Array.from({ length: pageHistoryLimit + 10 }, (_, index) => `p${index}`);
    const history = visited('start', ...pages);
    expect(history.entries).toHaveLength(pageHistoryLimit);
    expect(history.entries[0]?.key).toBe('p10');
    expect(currentEntry(history).key).toBe('p59');

    const entries = pages.map((key) => ({ key, location: app(key), pageState: {} }));
    const early = boundHistory({ entries, frameId: 'left', index: 3 });
    expect(early.entries).toHaveLength(pageHistoryLimit);
    expect(currentEntry(early).key).toBe('p3');
});

test('leaving a run of pages goes back to the last page before it', () => {
    const history = visited('settings', 'tasks', 'settings/profile', 'settings/members');
    expect(deltaBeforeRun(history, inSettings)).toBe(-2);
    expect(deltaBeforeRun(visited('settings', 'settings/members'), inSettings)).toBeNull();
    expect(deltaBeforeRun(visited('settings', 'tasks'), inSettings)).toBeNull();
});

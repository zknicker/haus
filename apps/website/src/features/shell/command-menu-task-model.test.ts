import { expect, test } from 'bun:test';
import { commandMenuTasks, matchingTaskLimit, recentTaskLimit } from './command-menu-task-model.ts';

const task = (
    id: string,
    title: string,
    lastActivityAt: string | null,
    facts: { archivedAt?: string; followed?: boolean } = {}
) => ({
    archivedAt: facts.archivedAt ?? null,
    createdAt: '2026-12-01T00:00:00Z',
    followed: facts.followed ?? true,
    id,
    lastActivityAt,
    title,
});

const active = [
    task('older', 'Fix login redirect', '2026-12-02T00:00:00Z'),
    task('unfollowed', 'Login page copy', '2026-12-09T00:00:00Z', { followed: false }),
    task('newer', 'Rotate the signing key', '2026-12-08T00:00:00Z'),
    task('silent', 'Tidy the login tests', null),
];
const archived = [
    task('old-archive', 'Login spike', null, { archivedAt: '2026-11-02T00:00:00Z' }),
    task('new-archive', 'Login throttling', null, { archivedAt: '2026-11-20T00:00:00Z' }),
];
const ids = (tasks: readonly { id: string }[]) => tasks.map((entry) => entry.id);

test('before anything is typed, my active Tasks lead by last activity and archived ones stay out', () => {
    const shown = commandMenuTasks({ active, archived, query: '  ' });
    expect(ids(shown.active)).toEqual(['newer', 'older', 'silent', 'unfollowed']);
    expect(shown.archived).toEqual([]);
    const many = Array.from({ length: 20 }, (_, index) => task(`t${index}`, 'Same', null));
    expect(commandMenuTasks({ active: many, archived, query: '' }).active).toHaveLength(
        recentTaskLimit
    );
});

test('a query matches every word of a title in any order, archived Tasks after active ones', () => {
    const shown = commandMenuTasks({ active, archived, query: 'LOGIN' });
    expect(ids(shown.active)).toEqual(['older', 'silent', 'unfollowed']);
    expect(ids(shown.archived)).toEqual(['new-archive', 'old-archive']);
    expect(ids(commandMenuTasks({ active, archived, query: 'redirect fix' }).active)).toEqual([
        'older',
    ]);
    expect(commandMenuTasks({ active, archived, query: 'login zebra' })).toEqual({
        active: [],
        archived: [],
    });
});

test('matches are capped, so one common word never buries the commands below', () => {
    const many = Array.from({ length: 30 }, (_, index) => task(`t${index}`, 'Deploy', null));
    expect(commandMenuTasks({ active: many, archived: [], query: 'deploy' }).active).toHaveLength(
        matchingTaskLimit
    );
});

import { describe, expect, test } from 'bun:test';
import {
    commentMessage,
    conflictsMessage,
    failingCheckMessage,
    owningTask,
    pullRequestStrip,
    quietChecksLabel,
} from './pull-request-model.ts';
import { testPullRequestComment, testPullRequestPage } from './pull-request.fixture.ts';

const page = testPullRequestPage();

describe('pullRequestStrip', () => {
    test('says in plain words whether it can merge and why not', () => {
        expect(pullRequestStrip(page)).toEqual({
            detail: null,
            status: 'success',
            title: 'Ready to merge',
        });
        expect(pullRequestStrip({ ...page, mergeability: { state: 'conflicts' } }).detail).toBe(
            'It has conflicts with main.'
        );
        expect(
            pullRequestStrip({
                ...page,
                mergeability: { reason: 'A check is failing.', state: 'blocked' },
            })
        ).toEqual({
            detail: 'A check is failing.',
            status: 'warning',
            title: 'This can’t merge yet',
        });
    });

    test('a failing check that does not block is still named', () => {
        expect(
            pullRequestStrip({ ...page, reading: { ...page.reading, checks: 'failing' } })
        ).toEqual({
            detail: 'A check is failing, but it does not block the merge.',
            status: 'warning',
            title: 'Ready to merge',
        });
    });

    test('a finished pull request says how it finished', () => {
        const settled = { ...page, mergeability: { state: 'settled' } as const };
        expect(
            pullRequestStrip({ ...settled, reading: { ...page.reading, state: 'merged' } }).title
        ).toBe('Merged into main');
        expect(
            pullRequestStrip({ ...settled, reading: { ...page.reading, state: 'closed' } }).title
        ).toBe('Closed without merging');
    });
});

describe('owningTask', () => {
    const [task] = page.tasks;

    test('prefers a Task that is still open, and needs a chat to send to', () => {
        const archived = { ...task!, archived: true, id: 'tsk_1' };
        expect(owningTask([archived, task!])?.id).toBe('tsk_12');
        expect(owningTask([archived])?.id).toBe('tsk_1');
        expect(owningTask([{ ...task!, chatId: null }])).toBeNull();
        expect(owningTask([])).toBeNull();
    });
});

describe('messages to a Task', () => {
    test('name the pull request and what to do', () => {
        expect(
            failingCheckMessage(page.reading.url, {
                name: 'e2e',
                url: 'https://github.com/acme/api/runs/7',
            })
        ).toBe(
            'The check "e2e" is failing on https://github.com/acme/api/pull/42. Please fix it.\nhttps://github.com/acme/api/runs/7'
        );
        expect(conflictsMessage(page.reading.url, 'main')).toBe(
            'https://github.com/acme/api/pull/42 has conflicts with main. Please resolve them.'
        );
    });

    test('a comment is linked, never quoted', () => {
        const message = commentMessage(
            testPullRequestComment({ kind: 'line', line: 8, path: 'src/page.tsx' })
        );
        expect(message).toBe(
            'octo left a comment on src/page.tsx:8. Please take care of it.\nhttps://github.com/acme/api/pull/42#issuecomment-1'
        );
    });
});

test('quietChecksLabel counts what passed and what was skipped', () => {
    expect(
        quietChecksLabel([{ state: 'passing' }, { state: 'passing' }, { state: 'skipped' }])
    ).toBe('2 passed, 1 skipped');
    expect(quietChecksLabel([{ state: 'skipped' }])).toBe('1 skipped');
});

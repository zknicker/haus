import { expect, test } from 'bun:test';
import type { PullRequestPage, PullRequestPageResult } from '@haus/api';
import { QueryClient } from '@tanstack/react-query';
import { testPullRequestPage } from '../../features/pull-requests/pull-request.fixture.ts';
import { mergeabilityRecheckInterval } from './mergeability-recheck.ts';

const queryKey = ['pull-request'];

test('a pull request GitHub is still checking is read again five times, then left alone', () => {
    const read = pullRequestReads();

    expect(read(mergeability({ state: 'checking' }))).toBe(2000);
    for (const _ of Array.from({ length: 4 })) {
        expect(read(mergeability({ state: 'checking' }))).toBe(2000);
    }
    expect(read(mergeability({ state: 'checking' }))).toBe(false);
    expect(read(mergeability({ state: 'checking' }))).toBe(false);
});

test('every other answer is never read again on a timer', () => {
    const read = pullRequestReads();

    expect(read(mergeability({ methods: ['squash'], state: 'ready' }))).toBe(false);
    expect(read(mergeability({ reason: 'A review is required.', state: 'blocked' }))).toBe(false);
    expect(read(mergeability({ state: 'conflicts' }))).toBe(false);
    expect(read(mergeability({ state: 'settled' }))).toBe(false);
    expect(read({ kind: 'unavailable', reason: 'no-access' })).toBe(false);
});

test('the count starts over once GitHub answers or the branch gets a new commit', () => {
    const read = pullRequestReads();
    const readUntilLeftAlone = (result: PullRequestPageResult) => {
        const intervals = Array.from({ length: 6 }, () => read(result));
        expect(intervals).toEqual([2000, 2000, 2000, 2000, 2000, false]);
    };

    readUntilLeftAlone(mergeability({ state: 'checking' }));
    expect(read(mergeability({ state: 'conflicts' }))).toBe(false);
    readUntilLeftAlone(mergeability({ state: 'checking' }));
    readUntilLeftAlone(mergeability({ state: 'checking' }, 'd4e5f6'));
});

function pullRequestReads() {
    const client = new QueryClient();
    return (result: PullRequestPageResult) => {
        client.setQueryData(queryKey, result);
        const query = client.getQueryCache().find<PullRequestPageResult>({ queryKey });
        if (!query) {
            throw new Error('The pull request was not cached');
        }
        const [page, checkAgainButton] = [
            mergeabilityRecheckInterval(query),
            mergeabilityRecheckInterval(query),
        ];
        expect(checkAgainButton).toBe(page);
        return page;
    };
}

function mergeability(state: PullRequestPage['mergeability'], headSha = 'a1b2c3') {
    const page = testPullRequestPage({ mergeability: state });
    return {
        kind: 'page',
        page: { ...page, reading: { ...page.reading, headSha } },
    } satisfies PullRequestPageResult;
}

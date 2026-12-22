import { expect, test } from 'bun:test';
import { pullRequestDestination } from './pull-request-destination.ts';

test('a GitHub pull request opens its page in Haus', () => {
    for (const url of [
        'https://github.com/Acme/API/pull/42',
        'https://github.com/acme/api/pull/42/files',
        'https://github.com/acme/api/pull/42#issuecomment-1',
    ]) {
        expect(pullRequestDestination(url, 'acme')).toBe('/s/acme/pulls/acme/api/42');
    }
});

test('links that are not GitHub pull requests have no page', () => {
    for (const url of [
        'https://github.com/acme/api/issues/42',
        'https://github.com/acme/api',
        'https://gitlab.com/acme/api/-/merge_requests/42',
        'https://github.com.evil.test/acme/api/pull/42',
    ]) {
        expect(pullRequestDestination(url, 'acme')).toBeNull();
    }
});

test('a surface outside a Server has no page to open', () => {
    expect(pullRequestDestination('https://github.com/acme/api/pull/42', undefined)).toBeNull();
});

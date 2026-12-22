import { describe, expect, test } from 'bun:test';
import { mergeRefusal } from './pull-request-merge.ts';
import { pullRequestMergeability } from './pull-request-mergeability.ts';
import type { PagePull } from './pull-request-page-schemas.ts';

const pull: PagePull = {
    additions: 1,
    base: { ref: 'main' },
    changed_files: 1,
    closed_at: null,
    commits: 1,
    created_at: '2026-11-01T08:00:00Z',
    deletions: 0,
    draft: false,
    head: { ref: 'fix', sha: 'abc' },
    mergeable: true,
    mergeable_state: 'clean',
    merged_at: null,
    state: 'open',
    title: 'Fix',
    user: null,
};
const everyMethod = {
    allow_merge_commit: true,
    allow_rebase_merge: true,
    allow_squash_merge: true,
};

function mergeability(
    change: Partial<PagePull>,
    rest: Partial<Parameters<typeof pullRequestMergeability>[0]> = {}
) {
    return pullRequestMergeability({
        checks: 'passing',
        pull: { ...pull, ...change },
        repository: everyMethod,
        reviewDecision: null,
        ...rest,
    });
}

describe('pullRequestMergeability', () => {
    test('a clean pull request offers what the repository allows, in GitHub order', () => {
        expect(mergeability({})).toEqual({
            methods: ['merge', 'squash', 'rebase'],
            state: 'ready',
        });
        expect(mergeability({ mergeable_state: 'has_hooks' }).state).toBe('ready');
        expect(mergeability({}, { repository: {} })).toEqual({
            reason: 'Haus is not allowed to merge in this repository.',
            state: 'blocked',
        });
    });

    test('GitHub still working it out is checking, and a closed one is settled', () => {
        expect(mergeability({ mergeable: null, mergeable_state: 'unknown' })).toEqual({
            state: 'checking',
        });
        expect(mergeability({ mergeable: null, state: 'closed' })).toEqual({ state: 'settled' });
    });

    test('a draft says so, and conflicts win over it', () => {
        expect(mergeability({ draft: true, mergeable_state: 'draft' })).toEqual({
            reason: 'This is still a draft.',
            state: 'blocked',
        });
        expect(mergeability({ draft: true, mergeable: false })).toEqual({ state: 'conflicts' });
    });

    test('a blocked one names the most useful reason', () => {
        const blocked = { mergeable_state: 'blocked' };
        const reason = (rest: Parameters<typeof mergeability>[1]) => mergeability(blocked, rest);
        expect(reason({ checks: 'failing' })).toMatchObject({ reason: 'A check is failing.' });
        expect(reason({ checks: 'pending' })).toMatchObject({
            reason: 'Checks are still running.',
        });
        expect(reason({ reviewDecision: 'REVIEW_REQUIRED' })).toMatchObject({
            reason: 'It needs an approving review.',
        });
        expect(mergeability({ mergeable_state: 'behind' })).toMatchObject({
            reason: 'It needs the latest changes from main first.',
        });
    });
});

describe('mergeRefusal', () => {
    test('permission refusals name Haus, and workflow files say where to go', () => {
        expect(
            mergeRefusal({ detail: 'Resource not accessible by integration', status: 403 })
        ).toBe('Haus is not allowed to merge in this repository.');
        expect(
            mergeRefusal({
                detail: 'refusing to allow a GitHub App to update workflow `.github/workflows/ci.yml` without `workflows` permission',
                status: 403,
            })
        ).toBe(
            'It changes a GitHub Actions workflow, and Haus is not allowed to do that. Merge it on GitHub.'
        );
    });

    test('an unexplained refusal still reads as a sentence', () => {
        expect(mergeRefusal({ detail: 'Pull Request is not mergeable', status: 405 })).toBe(
            'GitHub says this cannot be merged right now.'
        );
        expect(mergeRefusal({ detail: null, status: 422 })).toBe(
            'GitHub says this cannot be merged right now.'
        );
    });
});

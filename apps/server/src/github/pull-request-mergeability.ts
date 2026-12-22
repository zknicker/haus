import type {
    PullRequestMergeability,
    PullRequestMergeMethod,
    PullRequestReading,
} from '@haus/api';
import type { PagePull, PageReviewDecision } from './pull-request-page-schemas.ts';

export function pullRequestMergeability(input: {
    checks: PullRequestReading['checks'];
    methods: PullRequestMergeMethod[];
    pull: PagePull;
    reviewDecision: PageReviewDecision;
}) {
    const { pull } = input;
    if (pull.state === 'closed') {
        return { state: 'settled' } satisfies PullRequestMergeability;
    }
    if (pull.mergeable === false || pull.mergeable_state === 'dirty') {
        return { state: 'conflicts' } satisfies PullRequestMergeability;
    }
    if (pull.draft) {
        return blocked('This is still a draft.');
    }
    if (typeof pull.mergeable !== 'boolean' || pull.mergeable_state === 'unknown') {
        return { state: 'checking' } satisfies PullRequestMergeability;
    }
    if (pull.mergeable_state === 'behind') {
        return blocked(`It needs the latest changes from ${pull.base.ref} first.`);
    }
    if (pull.mergeable_state === 'blocked') {
        return blocked(blockedReason(input));
    }
    const { methods } = input;
    return methods.length > 0
        ? ({ methods, state: 'ready' } satisfies PullRequestMergeability)
        : blocked('Haus is not allowed to merge in this repository.');
}

function blockedReason({
    checks,
    reviewDecision,
}: {
    checks: PullRequestReading['checks'];
    reviewDecision: PageReviewDecision;
}) {
    if (reviewDecision === 'CHANGES_REQUESTED') {
        return 'A reviewer asked for changes.';
    }
    if (checks === 'failing') {
        return 'A check is failing.';
    }
    if (checks === 'pending') {
        return 'Checks are still running.';
    }
    return reviewDecision === 'REVIEW_REQUIRED'
        ? 'It needs an approving review.'
        : 'The rules of this repository block it.';
}

function blocked(reason: string) {
    return { reason, state: 'blocked' } satisfies PullRequestMergeability;
}

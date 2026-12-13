import { sql } from 'drizzle-orm';
import { stampsClaimTracked } from './claim-tier.ts';

export type ClaimStatus = 'todo' | 'in_progress' | 'in_review' | 'done' | 'closed';

const claimStatusTransitions: Record<ClaimStatus, readonly ClaimStatus[]> = {
    closed: ['todo', 'in_progress'],
    done: ['todo', 'in_progress', 'in_review', 'closed'],
    in_progress: ['in_review', 'done', 'closed'],
    in_review: ['done', 'in_progress', 'closed'],
    todo: ['in_progress', 'closed'],
};

interface ClaimStatusState {
    assigneeAgentId: null | string;
    claimedAt: Date | null | string;
    status: ClaimStatus;
}

export function claimStatusChangeError(
    claim: ClaimStatusState,
    next: ClaimStatus,
    options: { force: boolean }
) {
    if (claim.status === next) {
        return `The claim is already ${next}.`;
    }
    if (!(options.force || claimStatusTransitions[claim.status].includes(next))) {
        return `A claim cannot move from ${claim.status} to ${next}.`;
    }
    if (next === 'in_progress' && (claim.status === 'todo' || claim.status === 'closed')) {
        if (!claim.assigneeAgentId) {
            return 'Take the claim before moving it to in_progress.' satisfies null | string;
        }
        if (claim.status === 'todo' && claim.claimedAt !== null) {
            return 'Someone started this claim concurrently; refresh it before updating.' satisfies
                | null
                | string;
        }
    }
    return null;
}

export function claimStatusColumns(claim: ClaimStatusState, next: ClaimStatus) {
    const starts =
        next === 'in_progress' &&
        (claim.status === 'todo' || claim.status === 'closed') &&
        Boolean(claim.assigneeAgentId);
    return {
        status: next,
        ...(starts ? { claimedAt: sql`now()` } : {}),
        ...(next === 'todo' ? { claimedAt: null } : {}),
        ...(stampsClaimTracked(next) ? { trackedAt: sql`now()` } : {}),
    };
}

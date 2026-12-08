import type { ClaimTier } from '@haus/api';

export interface ClaimTierRow {
    messageId: string;
    origin: 'claimed' | 'composed' | 'converted';
    status: 'closed' | 'done' | 'in_progress' | 'in_review' | 'todo';
    trackedAt: Date | null;
}

const backgroundStatuses = new Set<ClaimTierRow['status']>(['in_progress', 'done']);

export function resolveClaimTier(claim: ClaimTierRow): ClaimTier {
    const background =
        claim.origin === 'claimed' &&
        backgroundStatuses.has(claim.status) &&
        claim.trackedAt === null;
    return background ? 'background' : 'tracked';
}

export function stampsClaimTracked(status: ClaimTierRow['status'] | undefined): boolean {
    return status !== undefined && !backgroundStatuses.has(status);
}

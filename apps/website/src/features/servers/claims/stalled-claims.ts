import type { ClaimOrigin, ClaimStatus, ClaimTier } from '../../claims/claim-presentation.ts';

export interface StalledClaim {
    live: boolean;
    origin: ClaimOrigin;
    status: ClaimStatus;
    tier: ClaimTier;
}

export function selectStalledClaims<TClaim extends StalledClaim>(
    items: readonly TClaim[]
): TClaim[] {
    return items.filter(
        (item) =>
            item.origin === 'claimed' &&
            item.status === 'in_progress' &&
            item.tier === 'tracked' &&
            !item.live
    );
}

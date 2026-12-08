export type ClaimStatus = 'todo' | 'in_progress' | 'in_review' | 'done' | 'closed';

export type ClaimOrigin = 'claimed' | 'composed' | 'converted';

export type ClaimTier = 'background' | 'tracked';

export const claimStatusLabels: Record<ClaimStatus, string> = {
    closed: 'Closed',
    done: 'Done',
    in_progress: 'In progress',
    in_review: 'In review',
    todo: 'Todo',
};

export function formatClaimNumber(claim: { number: number }) {
    return `#${claim.number}`;
}

export interface MessageClaim {
    assignee: {
        handle: string | null;
        id: string;
        kind?: 'agent';
    } | null;
    live: boolean;
    number: number;
    status: ClaimStatus;
    tier: ClaimTier;
}

export function messageClaimAssigneeLabel(claim: MessageClaim) {
    return claim.assignee?.handle ? `@${claim.assignee.handle}` : null;
}

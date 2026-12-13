export type ClaimStatus = 'todo' | 'in_progress' | 'in_review' | 'done' | 'closed';

export type ClaimOrigin = 'claimed' | 'composed' | 'converted';

export type ClaimTier = 'background' | 'tracked';

export const claimStatusOrder: ClaimStatus[] = [
    'todo',
    'in_progress',
    'in_review',
    'done',
    'closed',
];

export const claimStatusLabels: Record<ClaimStatus, string> = {
    closed: 'Closed',
    done: 'Done',
    in_progress: 'In progress',
    in_review: 'In review',
    todo: 'Todo',
};

export const claimStatusClasses: Record<ClaimStatus, string> = {
    closed: 'bg-[var(--label-gray-bg)] text-[var(--label-gray-fg)]',
    done: 'bg-[var(--label-green-bg)] text-[var(--label-green-fg)]',
    in_progress: 'bg-[var(--label-blue-bg)] text-[var(--label-blue-fg)]',
    in_review: 'bg-[var(--label-purple-bg)] text-[var(--label-purple-fg)]',
    todo: 'bg-[var(--label-orange-bg)] text-[var(--label-orange-fg)]',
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

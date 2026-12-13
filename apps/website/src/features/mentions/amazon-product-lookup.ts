import type { AmazonProductResult, AmazonProductSummary } from '@haus/api';

export type SettledAmazonProduct = Exclude<
    AmazonProductResult,
    { status: 'temporarilyUnavailable' }
> | null;

export type AmazonProductLookup =
    | { status: 'loading' }
    | { status: 'retrying' }
    | { status: 'temporarilyUnavailable' }
    | { status: 'unavailable' }
    | { status: 'ready'; product: AmazonProductSummary };

export interface AmazonProductQueryState {
    data: SettledAmazonProduct | undefined;
    errorUpdateCount: number;
    failureCount: number;
}

export function amazonProductLookupState(summary: AmazonProductQueryState) {
    if (summary.data?.status === 'found') {
        return summary.data;
    }
    if (summary.data === null || summary.data?.status === 'unavailable') {
        return { status: 'unavailable' } satisfies
            | Exclude<AmazonProductLookup, { status: 'ready' }>
            | { status: 'found'; product: AmazonProductSummary };
    }
    if (summary.errorUpdateCount > 0) {
        return { status: 'temporarilyUnavailable' } satisfies
            | Exclude<AmazonProductLookup, { status: 'ready' }>
            | { status: 'found'; product: AmazonProductSummary };
    }
    if (summary.failureCount > 0) {
        return { status: 'retrying' } satisfies
            | Exclude<AmazonProductLookup, { status: 'ready' }>
            | { status: 'found'; product: AmazonProductSummary };
    }
    return { status: 'loading' } satisfies
        | Exclude<AmazonProductLookup, { status: 'ready' }>
        | { status: 'found'; product: AmazonProductSummary };
}

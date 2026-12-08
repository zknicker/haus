import type { AmazonProductDetail, AmazonProductResult, AmazonProductSummary } from '@haus/api';

export type SettledAmazonProduct = Exclude<
    AmazonProductResult,
    { status: 'temporarilyUnavailable' }
> | null;

export type AmazonProductLookup =
    | { status: 'loading' }
    | { status: 'retrying' }
    | { status: 'temporarilyUnavailable' }
    | { status: 'unavailable' }
    | {
          status: 'ready';
          product: AmazonProductSummary & { price?: AmazonProductDetail['price'] };
          detailFailed: boolean;
      };

export interface AmazonProductQueryState {
    data: SettledAmazonProduct | undefined;
    errorUpdateCount: number;
    failureCount: number;
}

export function amazonProductLookupState(
    summary: AmazonProductQueryState
):
    | Exclude<AmazonProductLookup, { status: 'ready' }>
    | { status: 'found'; product: AmazonProductSummary } {
    if (summary.data?.status === 'found') {
        return summary.data;
    }
    if (summary.data === null || summary.data?.status === 'unavailable') {
        return { status: 'unavailable' };
    }
    if (summary.errorUpdateCount > 0) {
        return { status: 'temporarilyUnavailable' };
    }
    if (summary.failureCount > 0) {
        return { status: 'retrying' };
    }
    return { status: 'loading' };
}

import { shouldRetryQuery } from '../../lib/query-retry.ts';

const transientRetries = 3;
const fallbackDelayMs = 1000;
const maxDelayMs = 30_000;
export const amazonProductRecoveryMs = 15_000;

export class AmazonProductTemporaryError extends Error {
    readonly retryAfterSeconds: number;
    constructor(retryAfterSeconds: number) {
        super('Amazon product details are temporarily unavailable.');
        this.name = 'AmazonProductTemporaryError';
        this.retryAfterSeconds = retryAfterSeconds;
    }
}

export function retryAmazonProduct(failureCount: number, error: unknown): boolean {
    if (error instanceof AmazonProductTemporaryError) {
        return failureCount < transientRetries;
    }
    return shouldRetryQuery(failureCount, error);
}

export function amazonProductRetryDelay(failureCount: number, error: unknown): number {
    const floorMs =
        error instanceof AmazonProductTemporaryError
            ? error.retryAfterSeconds * 1000
            : fallbackDelayMs;
    return Math.min(floorMs * 2 ** Math.max(failureCount - 1, 0), maxDelayMs);
}

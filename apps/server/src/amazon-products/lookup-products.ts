import {
    type AmazonProductIdentity,
    type AmazonProductResult,
    amazonProductMaxRetryAfterSeconds,
} from '@haus/api';
import { McpUpstreamError } from '../server-mcp/errors.ts';
import {
    asRequestedProduct,
    parseProductSummary,
    RankWranglerError,
    summaryFields,
} from './rankwrangler-payload.ts';

export type RankWranglerRead = (args: Record<string, unknown>) => Promise<unknown>;

const defaultRetryAfterSeconds = 2;

export async function lookupProductSummary(read: RankWranglerRead, product: AmazonProductIdentity) {
    try {
        const summary = parseProductSummary(
            await read({ operation: 'get', ...product, include: [...summaryFields] })
        );
        return {
            status: 'found',
            product: asRequestedProduct(summary, product),
        } satisfies AmazonProductResult;
    } catch (error) {
        const retryAfter = transientRetryAfter(error);
        if (retryAfter === null) {
            warn('Amazon product summary failed', error);
            return { ...product, status: 'unavailable' } satisfies AmazonProductResult;
        }
        return {
            ...product,
            status: 'temporarilyUnavailable',
            retryAfterSeconds: retryAfter,
        } satisfies AmazonProductResult;
    }
}

function transientRetryAfter(error: unknown) {
    let seconds: number | null = null;
    if (error instanceof RankWranglerError) {
        if (!error.retryable) {
            return null;
        }
        seconds = error.retryAfterSeconds;
    } else if (!(error instanceof McpUpstreamError) || error.code === 'MCP_AUTH_REQUIRED') {
        return null;
    }
    const wait = Math.ceil(seconds ?? defaultRetryAfterSeconds);
    return Math.min(Math.max(wait, 1), amazonProductMaxRetryAfterSeconds);
}

function warn(message: string, error: unknown) {
    console.warn(`[haus] ${message}`, {
        code:
            error instanceof RankWranglerError || error instanceof McpUpstreamError
                ? error.code
                : undefined,
        error: error instanceof Error ? error.message : String(error),
    });
}

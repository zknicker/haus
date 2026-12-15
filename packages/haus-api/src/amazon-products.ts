import { z } from 'zod';

export const merchBaseMcpUrl = 'https://mcp.merchbase.co/mcp';
export const rankWranglerMcpUrl = 'https://rankwrangler.merchbase.co/mcp';
export const amazonProductIdentitySchema = z.object({
    asin: z.string().regex(/^B(?=[A-Z0-9]*\d)[A-Z0-9]{9}$/u),
    marketplaceId: z.literal('ATVPDKIKX0DER'),
});
export type AmazonProductIdentity = z.infer<typeof amazonProductIdentitySchema>;

const amazonThumbnailSchema = z.discriminatedUnion('status', [
    z.object({ status: z.literal('available'), url: z.url().startsWith('https://') }),
    z.object({ status: z.literal('unavailable') }),
]);

export const amazonProductSummarySchema = amazonProductIdentitySchema.extend({
    title: z.string().nullable(),
    brand: z.string().nullable().default(null),
    shortName: z.string().trim().min(1).nullable().default(null),
    /** Amazon's main product image. */
    imageUrl: z.url().startsWith('https://').nullable(),
    cutoutThumbnail: amazonThumbnailSchema.nullable().default(null),
    amazonListingStatus: z.enum(['active', 'deleted']),
});
export type AmazonProductSummary = z.infer<typeof amazonProductSummarySchema>;

/** Upper bound on the wait Server passes through from RankWrangler's `retryAfterSeconds`. */
export const amazonProductMaxRetryAfterSeconds = 30;

/**
 * One product's outcome from `mcp.amazonProduct`.
 * `temporarilyUnavailable` is a transient upstream problem worth retrying after
 * `retryAfterSeconds`; `unavailable` is final (unknown ASIN or a permanent error).
 */
export const amazonProductResultSchema = z.discriminatedUnion('status', [
    z.object({ status: z.literal('found'), product: amazonProductSummarySchema }),
    amazonProductIdentitySchema.extend({
        status: z.literal('temporarilyUnavailable'),
        retryAfterSeconds: z.number().int().min(1).max(amazonProductMaxRetryAfterSeconds),
    }),
    amazonProductIdentitySchema.extend({ status: z.literal('unavailable') }),
]);
export type AmazonProductResult = z.infer<typeof amazonProductResultSchema>;

export function parseAmazonProduct(value: string) {
    let asin = value;
    if (!/^B[A-Z0-9]{9}$/u.test(value)) {
        try {
            const url = new URL(value);
            if (
                !(
                    ['https:', 'http:'].includes(url.protocol) &&
                    ['amazon.com', 'www.amazon.com', 'smile.amazon.com', 'm.amazon.com'].includes(
                        url.hostname
                    )
                ) ||
                url.username ||
                url.password ||
                url.port
            ) {
                return null;
            }
            asin =
                url.pathname.match(
                    /\/(?:dp|gp\/product|gp\/aw\/d)\/(B[A-Z0-9]{9})(?:\/|$)/u
                )?.[1] ?? '';
        } catch {
            return null;
        }
    }
    const parsed = amazonProductIdentitySchema.safeParse({ asin, marketplaceId: 'ATVPDKIKX0DER' });
    return (parsed.success ? parsed.data : null) satisfies AmazonProductIdentity | null;
}

export function amazonProductUrl(product: AmazonProductIdentity) {
    return `https://www.amazon.com/dp/${product.asin}`;
}

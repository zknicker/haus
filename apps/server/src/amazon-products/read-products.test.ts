import { expect, test } from 'bun:test';
import type { AmazonProductSummary } from '@haus/api';
import { parseProductSummary, rankWranglerPayload } from './rankwrangler-payload.ts';

const product = {
    asin: 'B07XN9T11R',
    marketplaceId: 'ATVPDKIKX0DER',
    shortName: 'Freaky Lunch Lady',
    cutoutThumbnail: { status: 'available', url: 'https://images.example.com/cutout.webp' },
    title: 'Freaky Lunch Lady',
    brand: 'Lunch Lady Designs',
    imageUrl: 'https://images.example.com/product.jpg',
    amazonListingStatus: 'active',
} satisfies AmazonProductSummary;

const getPayload = (listing: object) => ({
    operation: 'get',
    data: {
        asin: product.asin,
        marketplaceId: product.marketplaceId,
        listing: {
            ...product,
            firstAvailableAt: null,
            bulletPoints: ['First', 'Second'],
            isMerchListing: true,
            ...listing,
        },
        category: null,
        salesRank: 1234,
        salesRankAverages: { last30Days: null, last90Days: null },
        price: { amountMinor: 1999, currencyCode: 'USD' },
        boughtInPastMonth: null,
    },
});

test('reads RankWrangler structured and text MCP envelopes', () => {
    const payload = getPayload({});
    expect(parseProductSummary({ structuredContent: payload })).toEqual(product);
    expect(
        parseProductSummary({ content: [{ type: 'text', text: JSON.stringify(payload) }] })
    ).toEqual(product);
});

test('a listing without an Amazon image reads as no image', () => {
    expect(parseProductSummary({ structuredContent: getPayload({ imageUrl: null }) })).toEqual({
        ...product,
        imageUrl: null,
    });
});

test('rejects upstream errors and invalid image URLs without inventing product data', () => {
    expect(() => rankWranglerPayload({ isError: true, structuredContent: product })).toThrow();
    expect(() =>
        parseProductSummary({ structuredContent: getPayload({ imageUrl: 'javascript:alert(1)' }) })
    ).toThrow();
});

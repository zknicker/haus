import { expect, test } from 'bun:test';
import type { AmazonProductSummary } from '@haus/api';
import { renderToStaticMarkup } from 'react-dom/server';
import type { AmazonProductLookup } from './amazon-product-lookup.ts';
import { AmazonProductPreview } from './amazon-product-preview.tsx';
import { AmazonReferenceChip, renderAmazonText } from './amazon-reference.tsx';
import { ReferenceChip } from './reference-chip.tsx';

const identity = { asin: 'B07XN9T11R', marketplaceId: 'ATVPDKIKX0DER' } as const;
const summary = {
    ...identity,
    shortName: 'Freaky Lunch Lady',
    cutoutThumbnail: { status: 'available', url: 'https://images.example.com/cutout.webp' },
    title: 'Freaky Lunch Lady Shirt',
    brand: 'Lunch Lady Designs',
    imageUrl: 'https://images.example.com/product.jpg',
    amazonListingStatus: 'active',
} satisfies AmazonProductSummary;
const chip = (lookup: AmazonProductLookup) =>
    renderToStaticMarkup(<AmazonReferenceChip lookup={lookup} product={identity} />);
const preview = (lookup: AmazonProductLookup) =>
    renderToStaticMarkup(<AmazonProductPreview lookup={lookup} />);

test('the hover shows only the product image, cutout first', () => {
    const markup = preview({ status: 'ready', product: summary });
    expect(markup).toContain('src="https://images.example.com/cutout.webp"');
    expect(markup).toContain('alt="Freaky Lunch Lady Shirt"');
    for (const text of ['Lunch Lady Designs', 'B07XN9T11R</code>', '<strong']) {
        expect(markup).not.toContain(text);
    }
    expect(preview({ status: 'ready', product: { ...summary, cutoutThumbnail: null } })).toContain(
        'src="https://images.example.com/product.jpg"'
    );
});
test('the hover stays empty until there is an image', () => {
    for (const lookup of [
        { status: 'loading' },
        { status: 'retrying' },
        { status: 'temporarilyUnavailable' },
        { status: 'unavailable' },
        { status: 'ready', product: { ...summary, cutoutThumbnail: null, imageUrl: null } },
    ] as const satisfies readonly AmazonProductLookup[]) {
        expect(preview(lookup)).toBe('');
    }
});
test('the chip renders from the pattern match before any product data', () => {
    const markup = chip({ status: 'loading' });
    expect(markup).toContain('aria-label="Open B07XN9T11R on Amazon"');
    expect(markup).toContain('href="https://www.amazon.com/dp/B07XN9T11R"');
    expect(markup).not.toContain('Copy ASIN');
    expect(markup).toContain('aria-busy="true"');
    expect(markup).toContain('reference-chip--product');
    expect(markup).toContain('animate-pulse');
    expect(markup).not.toContain('<img');
});
test('loaded product data fills the label and cutout in place', () => {
    const markup = chip({ status: 'ready', product: summary });
    expect(markup).toContain('aria-label="Open Freaky Lunch Lady on Amazon"');
    expect(markup).toContain('https://images.example.com/cutout.webp');
    expect(markup).not.toContain('aria-busy');
    const unenriched = chip({
        status: 'ready',
        product: { ...summary, shortName: null, cutoutThumbnail: null },
    });
    expect(unenriched).toContain('aria-label="Open B07XN9T11R on Amazon"');
    expect(unenriched).toContain('https://images.example.com/product.jpg');
});
test('failed lookups keep the ASIN chip linking to Amazon', () => {
    for (const lookup of [
        { status: 'unavailable' },
        { status: 'temporarilyUnavailable' },
    ] as const) {
        const markup = chip(lookup);
        expect(markup).toContain('aria-label="Open B07XN9T11R on Amazon"');
        expect(markup).toContain('href="https://www.amazon.com/dp/B07XN9T11R"');
        expect(markup).not.toContain('animate-pulse');
    }
});
test('a retrying lookup keeps the chip pulsing', () => {
    expect(chip({ status: 'retrying' })).toContain('animate-pulse');
});
test('product chips share the reference shell and thumbnail registry', () => {
    const markup = renderToStaticMarkup(
        <ReferenceChip
            id="https://amazon.com/dp/B07XN9T11R"
            kind="product"
            label="Freaky Lunch Lady"
            metadata={{ iconDataUrl: 'https://images.example.com/product.jpg' }}
        />
    );
    expect(markup).toContain('reference-chip--product');
    expect(markup).toContain('https://images.example.com/product.jpg');
    expect(markup).toContain('chip--tertiary');
});
test('bare ASIN scanning leaves nested code and links untouched', () => {
    const content = [
        <code key="code">B07XN9T11R</code>,
        <a href="https://example.com" key="link">
            B07XN9T11R
        </a>,
        ' BOOKSELLER XB07XN9T11R /B07XN9T11R ',
    ];
    expect(renderToStaticMarkup(renderAmazonText(content, 'server'))).toBe(
        renderToStaticMarkup(content)
    );
    expect(renderAmazonText('B07XN9T11R')).toBe('B07XN9T11R');
});

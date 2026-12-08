import type { AmazonProductSummary } from '@haus/api';
import type { AmazonProductLookup } from './amazon-product-lookup.ts';

export function AmazonProductPreview({ lookup }: { lookup: AmazonProductLookup }) {
    const product = lookup.status === 'ready' ? lookup.product : undefined;
    const image = product ? productImage(product) : undefined;
    if (!(product && image)) {
        return null;
    }
    return (
        <div className="haus-product-hover__image">
            <img
                alt={product.title ?? product.asin}
                className="size-28 object-contain"
                height={112}
                src={image}
                width={112}
            />
            <span aria-hidden="true" className="haus-product-hover__sparkle">
                ✦
            </span>
        </div>
    );
}

export function productImage(product: AmazonProductSummary): string | undefined {
    if (product.cutoutThumbnail?.status === 'available') {
        return product.cutoutThumbnail.url;
    }
    return product.imageUrl ?? undefined;
}

export function lookupInProgress(lookup: AmazonProductLookup): boolean {
    return lookup.status === 'loading' || lookup.status === 'retrying';
}

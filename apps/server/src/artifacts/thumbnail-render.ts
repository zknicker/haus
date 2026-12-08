export const artifactThumbnailEdge = 1024;
export const artifactThumbnailSourceMaxBytes = 50_000_000;
export const artifactThumbnailSourceMaxPixels = 40_000_000;

const thumbnailContentTypes = new Set([
    'image/avif',
    'image/gif',
    'image/jpeg',
    'image/png',
    'image/webp',
]);

export function isThumbnailSource(contentType: string) {
    return thumbnailContentTypes.has(contentType);
}

export async function renderArtifactThumbnail(source: Uint8Array): Promise<Uint8Array> {
    return await new bunImage.Image(source, {
        maxPixels: artifactThumbnailSourceMaxPixels,
    })
        .resize(artifactThumbnailEdge, artifactThumbnailEdge, {
            fit: 'inside',
            withoutEnlargement: true,
        })
        .webp({ quality: 82 })
        .bytes();
}

// WARNING: The pinned `bun-types` predates `Bun.Image`; drop this interface once it declares it.
interface BunImagePipeline {
    bytes(): Promise<Uint8Array>;
    resize(
        width: number,
        height: number,
        options: { fit: 'inside'; withoutEnlargement: boolean }
    ): BunImagePipeline;
    webp(options: { quality: number }): BunImagePipeline;
}
const bunImage = Bun as unknown as {
    Image: new (source: Uint8Array, options: { maxPixels: number }) => BunImagePipeline;
};

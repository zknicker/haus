import { decodePng } from '../avatar-generation/normalization.ts';

const sampleEdge = 32;

export async function sampleAvatarPixels(source: Uint8Array) {
    const png = await new bunImage.Image(source)
        .resize(sampleEdge, sampleEdge, { fit: 'fill' })
        .png()
        .bytes();
    return decodePng(png).pixels;
}

interface BunImagePipeline {
    bytes(): Promise<Uint8Array>;
    png(): BunImagePipeline;
    resize(width: number, height: number, options: { fit: 'fill' }): BunImagePipeline;
}
// WARNING: the pinned `bun-types` predates `Bun.Image`; drop this cast once it declares it.
const bunImage = Bun as unknown as {
    Image: new (source: Uint8Array) => BunImagePipeline;
};

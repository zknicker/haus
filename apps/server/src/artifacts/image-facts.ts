import type { ArtifactImageFacts } from '@haus/api';

export async function measureArtifactImage(source: Uint8Array) {
    const metadata = await new bunImage.Image(source).metadata();
    if (!(metadata.width > 0 && metadata.height > 0)) {
        throw new Error('Image has no pixel size.');
    }
    return {
        dpi: pngDpi(source),
        height: metadata.height,
        width: metadata.width,
    } satisfies ArtifactImageFacts;
}

const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
const metresPerInch = 0.0254;

export function pngDpi(bytes: Uint8Array) {
    if (!pngSignature.every((byte, index) => bytes[index] === byte)) {
        return null;
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let offset = 8;
    while (offset + 8 <= bytes.byteLength) {
        const length = view.getUint32(offset);
        const type = String.fromCharCode(...bytes.subarray(offset + 4, offset + 8));
        if (type === 'IDAT' || type === 'IEND') {
            return null;
        }
        if (type === 'pHYs' && length === 9 && offset + 17 <= bytes.byteLength) {
            const perMetreX = view.getUint32(offset + 8);
            const unit = bytes[offset + 16];
            return unit === 1 && perMetreX > 0 ? Math.round(perMetreX * metresPerInch) : null;
        }
        offset += 12 + length;
    }
    return null;
}

const bunImage = Bun as unknown as {
    Image: new (source: Uint8Array) => { metadata(): Promise<{ height: number; width: number }> };
};

import { afterEach, beforeEach, describe, expect, spyOn, test } from 'bun:test';
import { decodeAttachmentImage } from './attachment-image.ts';

let onDecode: () => void = () => undefined;

class DecodedImage {
    naturalHeight = 30;
    naturalWidth = 40;
    src = '';
    decode() {
        onDecode();
        return Promise.resolve();
    }
}

const originalImage = globalThis.Image;
let created: ReturnType<typeof spyOn<typeof URL, 'createObjectURL'>>;
let revoked: ReturnType<typeof spyOn<typeof URL, 'revokeObjectURL'>>;

beforeEach(() => {
    onDecode = () => undefined;
    globalThis.Image = DecodedImage as unknown as typeof Image;
    created = spyOn(URL, 'createObjectURL');
    revoked = spyOn(URL, 'revokeObjectURL');
});

afterEach(() => {
    globalThis.Image = originalImage;
    created.mockRestore();
    revoked.mockRestore();
});

describe('decodeAttachmentImage', () => {
    test('a decoded image keeps its object URL for the cache entry to own', async () => {
        const image = await decodeAttachmentImage(new Blob(['x']), new AbortController().signal);
        const url = created.mock.results[0]?.value as string;

        expect(image).toEqual({ height: 30, url, width: 40 });
        expect(url.startsWith('blob:')).toBe(true);
        expect(revoked.mock.calls).toEqual([]);
    });

    test('a query cancelled during decode revokes the URL nobody will own', async () => {
        const controller = new AbortController();
        onDecode = () => controller.abort();

        await expect(decodeAttachmentImage(new Blob(['x']), controller.signal)).rejects.toBe(
            controller.signal.reason
        );
        expect(revoked.mock.calls).toEqual([[created.mock.results[0]?.value as string]]);
    });
});

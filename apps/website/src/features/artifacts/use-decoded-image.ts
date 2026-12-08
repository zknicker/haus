import { useEffect, useState } from 'react';

export interface DecodableImage {
    id: string;
    url: string | undefined;
}

export function useDecodedImage(url: string | undefined): string | null {
    return useDecodedImages([{ id: 'image', url }]).get('image') ?? null;
}

export function useDecodedImages(images: readonly DecodableImage[]): ReadonlyMap<string, string> {
    const [decoded, setDecoded] = useState<ReadonlyMap<string, string>>(new Map());
    const signature = JSON.stringify(images);
    useEffect(() => {
        let live = true;
        for (const { id, url } of JSON.parse(signature) as DecodableImage[]) {
            if (!url) {
                continue;
            }
            const image = new Image();
            image.src = url;
            decodeImage(image).then(
                () => {
                    if (live) {
                        setDecoded((current) => new Map(current).set(id, url));
                    }
                },
                () => undefined
            );
        }
        return () => {
            live = false;
        };
    }, [signature]);
    return decoded;
}

function decodeImage(image: HTMLImageElement) {
    if (typeof image.decode === 'function') {
        return image.decode();
    }
    return new Promise<void>((resolve, reject) => {
        image.addEventListener('load', () => resolve(), { once: true });
        image.addEventListener('error', () => reject(new Error('Image failed to load.')), {
            once: true,
        });
    });
}

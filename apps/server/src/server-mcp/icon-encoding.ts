import { mcpIconMaxBytes } from '@haus/api';

export const iconMediaTypes = new Map<string, string>([
    ['image/jpeg', 'image/jpeg'],
    ['image/jpg', 'image/jpeg'],
    ['image/png', 'image/png'],
    ['image/vnd.microsoft.icon', 'image/x-icon'],
    ['image/webp', 'image/webp'],
    ['image/x-icon', 'image/x-icon'],
]);

export function readDataUrl(src: string) {
    const match = /^data:([^;,]+);base64,(.*)$/su.exec(src);
    if (!match) {
        return null;
    }
    const mediaType = normalizeMediaType(match[1]);
    try {
        return encodeIcon(Uint8Array.from(Buffer.from(match[2] ?? '', 'base64')), mediaType);
    } catch {
        return null;
    }
}

export function encodeFetchedIcon(bytes: Uint8Array, mediaType: string | null) {
    return encodeIcon(bytes, normalizeMediaType(mediaType));
}

function encodeIcon(bytes: Uint8Array, mediaType: null | string) {
    if (!mediaType || bytes.byteLength === 0 || bytes.byteLength > mcpIconMaxBytes) {
        return null;
    }
    const resolved = rasterMediaType(bytes);
    const pngFavicon = mediaType === 'image/x-icon' && resolved === 'image/png';
    if (!resolved || (resolved !== mediaType && !pngFavicon)) {
        return null;
    }
    return `data:${resolved};base64,${Buffer.from(bytes).toString('base64')}`;
}

function rasterMediaType(bytes: Uint8Array) {
    if (startsWith(bytes, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) {
        return 'image/png' satisfies null | string;
    }
    if (startsWith(bytes, [0xff, 0xd8, 0xff])) {
        return 'image/jpeg' satisfies null | string;
    }
    if (startsWith(bytes, [0x52, 0x49, 0x46, 0x46]) && readAscii(bytes, 8, 4) === 'WEBP') {
        return 'image/webp' satisfies null | string;
    }
    if (startsWith(bytes, [0x00, 0x00, 0x01, 0x00])) {
        return 'image/x-icon' satisfies null | string;
    }
    return null;
}

function normalizeMediaType(value: null | string | undefined) {
    if (!value) {
        return null;
    }
    return iconMediaTypes.get(value.split(';')[0]?.trim().toLowerCase() ?? '') ?? null;
}

function startsWith(bytes: Uint8Array, signature: number[]) {
    return (
        bytes.byteLength >= signature.length &&
        signature.every((byte, index) => bytes[index] === byte)
    );
}

function readAscii(bytes: Uint8Array, offset: number, length: number) {
    return String.fromCharCode(...bytes.slice(offset, offset + length));
}

export interface PublicContent {
    contentType: string;
    disposition: 'inline' | 'attachment';
}

const inlineMedia = new Set([
    'image/png',
    'image/jpeg',
    'image/gif',
    'image/webp',
    'image/avif',
    'image/svg+xml',
    'application/pdf',
    'video/mp4',
    'video/webm',
    'audio/mpeg',
    'audio/mp4',
    'audio/wav',
    'audio/ogg',
    'audio/webm',
]);
const textTypes = new Set([
    'application/json',
    'application/xml',
    'application/yaml',
    'application/x-yaml',
    'application/javascript',
    'application/x-ndjson',
]);

export function publicContent(storedType: string) {
    const mime = storedType.split(';')[0]?.trim().toLowerCase() ?? '';
    if (inlineMedia.has(mime)) {
        return { contentType: mime, disposition: 'inline' } satisfies PublicContent;
    }
    if (mime.startsWith('text/') || textTypes.has(mime) || mime.endsWith('+json')) {
        return {
            contentType: 'text/plain; charset=utf-8',
            disposition: 'inline',
        } satisfies PublicContent;
    }
    return {
        contentType: 'application/octet-stream',
        disposition: 'attachment',
    } satisfies PublicContent;
}

export function publicResponseHeaders(contentType: string) {
    return {
        'cache-control': 'public, max-age=60',
        ...(contentType === 'application/pdf'
            ? {}
            : {
                  'content-security-policy':
                      "default-src 'none'; style-src 'unsafe-inline'; sandbox",
              }),
        'cross-origin-resource-policy': 'cross-origin',
        'referrer-policy': 'no-referrer',
        'x-content-type-options': 'nosniff',
    } satisfies Record<string, string>;
}

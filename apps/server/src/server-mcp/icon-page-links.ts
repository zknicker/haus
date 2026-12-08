export const iconPageMaxBytes = 256 * 1024;

export const iconPageMaxCandidates = 3;

export interface PageIconLink {
    mimeType?: string;
    sizes?: string[];
    src: string;
}

const appleTouchIconSizes = ['180x180'];

export function parsePageIconLinks(html: string, pageUrl: string): PageIconLink[] {
    const head = html.split(/<\/head\s*>/iu)[0] ?? '';
    const links: PageIconLink[] = [];
    for (const match of head.matchAll(/<link\b([^>]*)>/giu)) {
        const link = readIconLink(readAttributes(match[1] ?? ''), pageUrl);
        if (link) {
            links.push(link);
        }
    }
    return links;
}

export function siteHomeUrl(faviconUrl: null | string): null | string {
    return faviconUrl ? new URL('/', faviconUrl).toString() : null;
}

export function decodePage(bytes: Uint8Array, mediaType: null | string): null | string {
    const type = mediaType?.split(';')[0]?.trim().toLowerCase();
    if (type !== 'text/html' && type !== 'application/xhtml+xml') {
        return null;
    }
    return new TextDecoder('utf-8', { fatal: false }).decode(bytes);
}

function readIconLink(attributes: Map<string, string>, pageUrl: string): PageIconLink | null {
    const rel = (attributes.get('rel') ?? '').toLowerCase().split(/\s+/u);
    const isAppleTouch = rel.some((token) => token.startsWith('apple-touch-icon'));
    if (!(isAppleTouch || rel.includes('icon'))) {
        return null;
    }
    const src = sameOriginHref(attributes.get('href'), pageUrl);
    if (!src) {
        return null;
    }
    const declaredSizes = attributes.get('sizes')?.trim().split(/\s+/u).filter(Boolean) ?? [];
    const sizes = declaredSizes.length > 0 || !isAppleTouch ? declaredSizes : appleTouchIconSizes;
    const mimeType = linkMimeType(attributes.get('type'), src);
    return {
        src,
        ...(sizes.length > 0 ? { sizes } : {}),
        ...(mimeType ? { mimeType } : {}),
    };
}

function linkMimeType(declared: string | undefined, src: string): string | undefined {
    const type = declared?.trim();
    if (type) {
        return type;
    }
    return /\.svg(?:[?#]|$)/iu.test(src) ? 'image/svg+xml' : undefined;
}

function sameOriginHref(href: string | undefined, pageUrl: string): null | string {
    if (!href) {
        return null;
    }
    try {
        const page = new URL(pageUrl);
        const resolved = new URL(decodeEntities(href.trim()), page);
        return resolved.protocol === 'https:' && resolved.origin === page.origin
            ? resolved.toString()
            : null;
    } catch {
        return null;
    }
}

function readAttributes(source: string): Map<string, string> {
    const attributes = new Map<string, string>();
    const pattern = /([^\s"'=<>/]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/gu;
    for (const match of source.matchAll(pattern)) {
        const name = match[1]?.toLowerCase();
        if (name && !attributes.has(name)) {
            attributes.set(name, match[2] ?? match[3] ?? match[4] ?? '');
        }
    }
    return attributes;
}

function decodeEntities(value: string): string {
    return value
        .replaceAll('&amp;', '&')
        .replaceAll('&quot;', '"')
        .replaceAll('&#39;', "'")
        .replaceAll('&#x2F;', '/');
}

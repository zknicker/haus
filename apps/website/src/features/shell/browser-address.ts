export type BrowserAddressIntent = { kind: 'go'; url: string } | { kind: 'search'; url: string };

export function resolveBrowserAddress(value: string) {
    return classifyBrowserAddress(value).url;
}

export function classifyBrowserAddress(value: string) {
    if (/^[\w.-]+:\d+(?:[/?#]|$)/.test(value) || /^localhost(?:[/?#]|$)/i.test(value)) {
        const scheme = /^(?:localhost|127\.0\.0\.1)\b/i.test(value) ? 'http' : 'https';
        return { kind: 'go', url: `${scheme}://${value}` } satisfies BrowserAddressIntent;
    }
    if (/^[a-z][a-z\d+.-]*:/i.test(value)) {
        return { kind: 'go', url: value } satisfies BrowserAddressIntent;
    }
    if (!/\s/.test(value) && value.includes('.')) {
        return { kind: 'go', url: `https://${value}` } satisfies BrowserAddressIntent;
    }
    return {
        kind: 'search',
        url: `https://www.google.com/search?q=${encodeURIComponent(value)}`,
    } satisfies BrowserAddressIntent;
}

export function formatBrowserDisplayUrl(url: string) {
    if (url === '' || url === 'about:blank') {
        return '';
    }
    let parsed: URL;
    try {
        parsed = new URL(url);
    } catch {
        return url;
    }
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
        return url;
    }
    const host = parsed.host.replace(/^www\./i, '');
    const path = decodePath(parsed.pathname).replace(/\/+$/, '');
    return `${host}${path}`;
}

function decodePath(pathname: string) {
    try {
        return decodeURI(pathname);
    } catch {
        return pathname;
    }
}

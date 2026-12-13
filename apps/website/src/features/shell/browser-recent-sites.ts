import type { BrowserHistoryEntry } from '../../hooks/browser/use-browser-history.ts';

export interface BrowserRecentSite {
    faviconUrl: string | null;
    label: string;
    origin: string;
    url: string;
}

const recentSiteLimit = 8;

export function selectRecentSites(history: BrowserHistoryEntry[]) {
    const sites = new Map<string, BrowserRecentSite>();
    for (const entry of history) {
        const url = parseWebUrl(entry.url);
        if (!url) {
            continue;
        }
        const site = sites.get(url.origin);
        if (site) {
            site.faviconUrl ??= entry.faviconUrl;
            continue;
        }
        if (sites.size === recentSiteLimit) {
            continue;
        }
        sites.set(url.origin, {
            faviconUrl: entry.faviconUrl,
            label: entry.title.trim() || url.host.replace(/^www\./, ''),
            origin: url.origin,
            url: entry.url,
        });
    }
    return [...sites.values()] satisfies BrowserRecentSite[];
}

function parseWebUrl(value: string) {
    try {
        const url = new URL(value);
        return url.protocol === 'http:' || url.protocol === 'https:' ? url : null;
    } catch {
        return null;
    }
}

import { toast } from '@heroui/react';
import * as React from 'react';
import { type BrowserTab, isFaviconUrl } from '../../lib/desktop-browser.ts';

export interface BrowserHistoryEntry {
    faviconUrl: string | null;
    title: string;
    url: string;
}
const historyKey = 'haus.browser.history';

export function useBrowserHistory(tabs: BrowserTab[]) {
    const history = React.useSyncExternalStore(subscribe, getHistory);
    const seen = React.useRef(new Map<string, string>());
    React.useEffect(() => {
        const visited = tabs.filter((tab) => {
            const signature = `${tab.url}\n${tab.title}\n${tab.faviconUrl ?? ''}`;
            if (
                tab.id.startsWith('brw_') ||
                tab.loading ||
                tab.error ||
                !/^https?:/.test(tab.url) ||
                seen.current.get(tab.id) === signature
            ) {
                return false;
            }
            seen.current.set(tab.id, signature);
            return true;
        });
        if (visited.length) {
            saveHistory(mergeBrowserHistory(getHistory(), visited));
        }
    }, [tabs]);
    return history;
}

export function removeBrowserHistoryEntry(url: string) {
    saveHistory(removeFromBrowserHistory(getHistory(), url));
}

export function removeFromBrowserHistory(previous: BrowserHistoryEntry[], url: string) {
    return previous.filter((entry) => entry.url !== url);
}

export function mergeBrowserHistory(
    previous: BrowserHistoryEntry[],
    visited: BrowserHistoryEntry[]
) {
    const previousByUrl = new Map(previous.map((entry) => [entry.url, entry]));
    const visitedByUrl = new Map(
        visited.map(({ url, title, faviconUrl }) => [
            url,
            { faviconUrl: faviconUrl ?? previousByUrl.get(url)?.faviconUrl ?? null, title, url },
        ])
    );
    return [
        ...[...visitedByUrl.values()].reverse(),
        ...previous.filter((entry) => !visitedByUrl.has(entry.url)),
    ].slice(0, 50);
}

export function parseBrowserHistory(value: unknown) {
    if (!Array.isArray(value)) {
        return [] satisfies BrowserHistoryEntry[];
    }
    return value
        .flatMap((entry: unknown) => {
            if (
                !entry ||
                typeof entry !== 'object' ||
                !('url' in entry && typeof entry.url === 'string') ||
                !('title' in entry && typeof entry.title === 'string') ||
                !isHistoryUrl(entry.url)
            ) {
                return [];
            }
            const faviconUrl =
                'faviconUrl' in entry && isFaviconUrl(entry.faviconUrl) ? entry.faviconUrl : null;
            return [{ faviconUrl, title: entry.title, url: entry.url }];
        })
        .slice(0, 50);
}

let current: BrowserHistoryEntry[] | null = null;
const listeners = new Set<() => void>();

function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => {
        listeners.delete(listener);
    };
}

function getHistory() {
    current ??= readHistory();
    return current;
}

function saveHistory(next: BrowserHistoryEntry[]) {
    try {
        localStorage.setItem(historyKey, JSON.stringify(next));
    } catch (error) {
        toast.warning('Browser history stays in this window', {
            description: error instanceof Error ? error.message : 'Local storage is unavailable.',
        });
    }
    current = next;
    for (const listener of listeners) {
        listener();
    }
}

function readHistory() {
    try {
        return parseBrowserHistory(JSON.parse(localStorage.getItem(historyKey) ?? '[]'));
    } catch {
        return [] satisfies BrowserHistoryEntry[];
    }
}

function isHistoryUrl(value: string) {
    try {
        const url = new URL(value);
        return ['http:', 'https:'].includes(url.protocol) && !url.username && !url.password;
    } catch {
        return false;
    }
}

import type { BrowserHistoryEntry } from '../../hooks/browser/use-browser-history.ts';
import { classifyBrowserAddress, formatBrowserDisplayUrl } from './browser-address.ts';

export type BrowserMatchRange = readonly [number, number];

export type BrowserAddressSuggestion =
    | {
          kind: 'go' | 'search';
          id: 'input';
          label: string;
          value: string;
      }
    | {
          kind: 'history';
          id: string;
          entry: BrowserHistoryEntry;
          displayUrl: string;
          title: string;
          titleMatch: BrowserMatchRange | null;
          displayUrlMatch: BrowserMatchRange | null;
          value: string;
      };

export const browserAddressSuggestionLimit = 8;

export function selectBrowserAddressSuggestions({
    history,
    pageUrl,
    query,
}: {
    history: BrowserHistoryEntry[];
    pageUrl: string;
    query: string | null;
}) {
    const entries = dedupeByUrl(history);
    const text = query?.trim() ?? '';
    if (query === null) {
        return entries
            .filter((entry) => entry.url !== pageUrl)
            .slice(0, browserAddressSuggestionLimit)
            .map((entry) => historyRow(entry, ''));
    }
    if (!text) {
        return [] satisfies BrowserAddressSuggestion[];
    }
    const intent = classifyBrowserAddress(text);
    const first: BrowserAddressSuggestion = {
        kind: intent.kind,
        id: 'input',
        label: intent.kind === 'go' ? `Go to ${text}` : `Search Google for “${text}”`,
        value: text,
    };
    const needle = text.toLowerCase();
    const matches = entries
        .map((entry, recency) => ({ entry, recency, tier: matchTier(entry, needle) }))
        .filter(
            (match): match is typeof match & { tier: number } =>
                match.tier !== null && match.entry.url !== intent.url
        )
        .sort((a, b) => a.tier - b.tier || a.recency - b.recency)
        .slice(0, browserAddressSuggestionLimit - 1)
        .map(({ entry }) => historyRow(entry, needle));
    return [first, ...matches] satisfies BrowserAddressSuggestion[];
}

export function matchTier(entry: BrowserHistoryEntry, needle: string) {
    const address = formatBrowserDisplayUrl(entry.url).toLowerCase();
    if (address.startsWith(needle)) {
        return 0;
    }
    const title = entry.title.toLowerCase();
    if (wordStart(title, needle) !== -1 || wordStart(address, needle) !== -1) {
        return 1;
    }
    if (title.includes(needle) || entry.url.toLowerCase().includes(needle)) {
        return 2;
    }
    return null;
}

export function findBrowserMatch(text: string, needle: string) {
    if (!needle) {
        return null;
    }
    const haystack = text.toLowerCase();
    const atWord = wordStart(haystack, needle);
    const start = atWord === -1 ? haystack.indexOf(needle) : atWord;
    return (
        start === -1 ? null : [start, start + needle.length]
    ) satisfies BrowserMatchRange | null;
}

function historyRow(entry: BrowserHistoryEntry, needle: string) {
    const displayUrl = formatBrowserDisplayUrl(entry.url);
    const title = entry.title.trim() || displayUrl;
    return {
        kind: 'history',
        id: `history:${entry.url}`,
        entry,
        displayUrl,
        title,
        titleMatch: findBrowserMatch(title, needle),
        displayUrlMatch: title === displayUrl ? null : findBrowserMatch(displayUrl, needle),
        value: entry.url,
    } satisfies BrowserAddressSuggestion;
}

function wordStart(haystack: string, needle: string) {
    for (let index = haystack.indexOf(needle); index !== -1;) {
        if (index === 0 || !/[\p{L}\p{N}]/u.test(haystack[index - 1] ?? '')) {
            return index;
        }
        index = haystack.indexOf(needle, index + 1);
    }
    return -1;
}

function dedupeByUrl(history: BrowserHistoryEntry[]) {
    const seen = new Set<string>();
    return history.filter((entry) => !seen.has(entry.url) && seen.add(entry.url));
}

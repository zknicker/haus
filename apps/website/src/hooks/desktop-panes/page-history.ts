import type { PageEntry, PageHistory, PageLocation, PageState } from './panes-model.ts';

export const pageHistoryLimit = 50;

export function newHistory(location: PageLocation, entryKey: string) {
    return {
        entries: [{ key: entryKey, location, pageState: {} }],
        frameId: entryKey,
        index: 0,
    } satisfies PageHistory;
}

export function currentEntry(history: PageHistory) {
    const entry = history.entries[history.index];
    if (!entry) {
        throw new Error('A pane has no current history entry.');
    }
    return entry;
}

export function navigateHistory(
    history: PageHistory,
    location: PageLocation,
    mode: 'push' | 'replace',
    entryKey: string
) {
    const entry: PageEntry = { key: entryKey, location, pageState: {} };
    if (mode === 'replace') {
        return {
            ...history,
            entries: history.entries.map((item, index) => (index === history.index ? entry : item)),
        } satisfies PageHistory;
    }
    return boundHistory({
        ...history,
        entries: [...history.entries.slice(0, history.index + 1), entry],
        index: history.index + 1,
    });
}

export function goHistory(history: PageHistory, delta: number) {
    const index = history.index + delta;
    if (delta === 0 || !Number.isInteger(index) || index < 0 || index >= history.entries.length) {
        return null;
    }
    return { ...history, index } satisfies PageHistory | null;
}

export function deltaBeforeRun(history: PageHistory, inRun: (location: PageLocation) => boolean) {
    for (let index = history.index; index >= 0; index -= 1) {
        const entry = history.entries[index];
        if (!(entry && inRun(entry.location))) {
            return index === history.index ? null : index - history.index;
        }
    }
    return null;
}

export function savePageStateInHistory(
    history: PageHistory,
    entryKey: string,
    pageState: PageState
) {
    return {
        ...history,
        entries: history.entries.map((item) =>
            item.key === entryKey
                ? { ...item, pageState: { ...item.pageState, ...pageState } }
                : item
        ),
    } satisfies PageHistory;
}

export function boundHistory(history: PageHistory) {
    const overflow = history.entries.length - pageHistoryLimit;
    if (overflow <= 0) {
        return history;
    }
    const start = Math.min(overflow, history.index);
    return {
        ...history,
        entries: history.entries.slice(start, start + pageHistoryLimit),
        index: history.index - start,
    } satisfies PageHistory;
}

export function withoutPages(history: PageHistory, isGone: (location: PageLocation) => boolean) {
    const kept = history.entries.filter(({ location }) => !isGone(location));
    if (kept.length === history.entries.length) {
        return history;
    }
    const before = history.entries
        .slice(0, history.index + 1)
        .filter(({ location }) => !isGone(location));
    return kept.length === 0
        ? null
        : ({
              ...history,
              entries: kept,
              index: Math.max(0, before.length - 1),
          } satisfies PageHistory);
}

export function sameLocation(a: PageLocation, b: PageLocation) {
    if (a.kind === 'app' && b.kind === 'app') {
        return a.path === b.path;
    }
    return a.kind === 'browser' && b.kind === 'browser' && a.viewId === b.viewId;
}

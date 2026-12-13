import {
    type DesktopTab,
    type TabHistory,
    type TabLocation,
    type TabPageState,
    tabHistoryLimit,
} from './desktop-tabs-model.ts';

export function newTab(tabId: string, location: TabLocation, entryKey: string) {
    return {
        history: { entries: [{ key: entryKey, location, pageState: {} }], index: 0 },
        id: tabId,
    } satisfies DesktopTab;
}

export function navigateHistory(
    history: TabHistory,
    location: TabLocation,
    mode: 'push' | 'replace',
    entryKey: string
) {
    const entry = { key: entryKey, location, pageState: {} };
    if (mode === 'replace') {
        return {
            entries: history.entries.map((item, index) => (index === history.index ? entry : item)),
            index: history.index,
        } satisfies TabHistory;
    }
    return boundHistory({
        entries: [...history.entries.slice(0, history.index + 1), entry],
        index: history.index + 1,
    });
}

export function goHistory(history: TabHistory, delta: number) {
    const index = history.index + delta;
    if (delta === 0 || !Number.isInteger(index) || index < 0 || index >= history.entries.length) {
        return null;
    }
    return { entries: history.entries, index } satisfies TabHistory | null;
}

export function deltaBeforeRun(history: TabHistory, inRun: (location: TabLocation) => boolean) {
    for (let index = history.index; index >= 0; index -= 1) {
        const entry = history.entries[index];
        if (!(entry && inRun(entry.location))) {
            return index === history.index ? null : index - history.index;
        }
    }
    return null;
}

export function savePageStateInHistory(history: TabHistory, pageState: TabPageState) {
    return {
        entries: history.entries.map((item, index) =>
            index === history.index
                ? { ...item, pageState: { ...item.pageState, ...pageState } }
                : item
        ),
        index: history.index,
    } satisfies TabHistory;
}

export function boundHistory(history: TabHistory) {
    const overflow = history.entries.length - tabHistoryLimit;
    if (overflow <= 0) {
        return history;
    }
    const start = Math.min(overflow, history.index);
    return {
        entries: history.entries.slice(start, start + tabHistoryLimit),
        index: history.index - start,
    } satisfies TabHistory;
}

export function sameLocation(a: TabLocation, b: TabLocation) {
    if (a.kind === 'app' && b.kind === 'app') {
        return a.path === b.path;
    }
    if (a.kind === 'browser' && b.kind === 'browser') {
        return a.viewId === b.viewId;
    }
    return a.kind === 'newTab' && b.kind === 'newTab';
}

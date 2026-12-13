import type { DesktopTabsState, TabPageState } from './desktop-tabs-model.ts';
import { type DesktopTabsAction, desktopTabsReducer } from './desktop-tabs-reducer.ts';

export interface DesktopTabsStore {
    dispatch: (action: DesktopTabsAction) => void;
    latest: () => DesktopTabsState;
    savePageState: (tabId: string, pageState: TabPageState) => void;
    snapshot: () => DesktopTabsState;
    subscribe: (listener: () => void) => () => void;
    subscribeLatest: (listener: () => void) => () => void;
}

export function createDesktopTabsStore(initial: DesktopTabsState) {
    let latest = initial;
    let rendered = initial;
    const renderListeners = new Set<() => void>();
    const latestListeners = new Set<() => void>();
    const listen = (listeners: Set<() => void>) => (listener: () => void) => {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    };
    const emit = (listeners: Set<() => void>) => {
        for (const listener of [...listeners]) {
            listener();
        }
    };
    const apply = (action: DesktopTabsAction) => {
        const next = desktopTabsReducer(latest, action);
        if (next === latest) {
            return false;
        }
        latest = next;
        emit(latestListeners);
        return true;
    };
    return {
        dispatch: (action) => {
            apply(action);
            if (latest !== rendered) {
                rendered = latest;
                emit(renderListeners);
            }
        },
        latest: () => latest,
        savePageState: (tabId, pageState) => {
            apply({ kind: 'savePageState', pageState, tabId });
        },
        snapshot: () => rendered,
        subscribe: listen(renderListeners),
        subscribeLatest: listen(latestListeners),
    } satisfies DesktopTabsStore;
}

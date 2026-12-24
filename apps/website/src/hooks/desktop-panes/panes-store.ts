import { savePageStateInHistory } from './page-history.ts';
import type { DesktopPanesState, PageState, PaneSide } from './panes-model.ts';

export interface DesktopPanesStore {
    latest: () => DesktopPanesState;
    savePageState: (pane: PaneSide, entryKey: string, pageState: PageState) => void;
    snapshot: () => DesktopPanesState;
    subscribe: (listener: () => void) => () => void;
    subscribeLatest: (listener: () => void) => () => void;
    update: (change: (state: DesktopPanesState) => DesktopPanesState) => void;
}

export function createDesktopPanesStore(initial: DesktopPanesState) {
    let latest = initial;
    let rendered = initial;
    const renderListeners = new Set<() => void>();
    const latestListeners = new Set<() => void>();
    const apply = (next: DesktopPanesState) => {
        if (next !== latest) {
            latest = next;
            emit(latestListeners);
        }
    };
    return {
        latest: () => latest,
        savePageState: (pane, entryKey, pageState) => {
            const history = latest[pane];
            if (history) {
                apply({ ...latest, [pane]: savePageStateInHistory(history, entryKey, pageState) });
            }
        },
        snapshot: () => rendered,
        subscribe: listenTo(renderListeners),
        subscribeLatest: listenTo(latestListeners),
        update: (change) => {
            apply(change(latest));
            if (latest !== rendered) {
                rendered = latest;
                emit(renderListeners);
            }
        },
    } satisfies DesktopPanesStore;
}

function listenTo(listeners: Set<() => void>) {
    return (listener: () => void) => {
        listeners.add(listener);
        return () => {
            listeners.delete(listener);
        };
    };
}

function emit(listeners: Set<() => void>) {
    for (const listener of [...listeners]) {
        listener();
    }
}

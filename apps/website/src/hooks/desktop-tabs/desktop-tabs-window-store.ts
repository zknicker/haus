import type { DesktopTabsState, TabBundle, TabLocation } from './desktop-tabs-model.ts';
import { initialDesktopTabs } from './desktop-tabs-reducer.ts';
import {
    desktopTabsStorageKey,
    parseDesktopTabs,
    serializeDesktopTabs,
} from './desktop-tabs-storage.ts';
import { windowOfTabs } from './desktop-tabs-transfer.ts';

export type DesktopTabStore = Pick<Storage, 'getItem' | 'setItem'>;

export function readWindowTabs(input: {
    claimed?: TabBundle | null;
    home: TabLocation;
    ids: { entryKey: string; tabId: string };
    seed: TabLocation | null;
    serverId: string;
    store: DesktopTabStore | null;
}): DesktopTabsState {
    const own = readItem(input.store, desktopTabsStorageKey(input.serverId));
    if (own) {
        return parseDesktopTabs(own, input.home, input.ids);
    }
    if (input.claimed) {
        return windowOfTabs(input.claimed);
    }
    return initialDesktopTabs(input.seed ?? input.home, input.ids);
}

export function writeWindowTabs(
    store: DesktopTabStore | null,
    serverId: string,
    state: DesktopTabsState
) {
    if (!(store && state.primary)) {
        return;
    }
    try {
        store.setItem(desktopTabsStorageKey(serverId), serializeDesktopTabs(state));
    } catch {}
}

export function browserTabStore(): DesktopTabStore | null {
    try {
        return sessionStorage;
    } catch {
        return null;
    }
}

function readItem(store: DesktopTabStore | null, key: string) {
    try {
        return store?.getItem(key) ?? null;
    } catch {
        return null;
    }
}

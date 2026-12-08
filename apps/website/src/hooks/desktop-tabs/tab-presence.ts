import * as React from 'react';
import type { PaneSide } from './desktop-tabs-model.ts';

export interface TabPresence {
    focusedPane: boolean;
    pane: PaneSide | null;
    shown: boolean;
    tabId: string | null;
}

export const routedPagePresence: TabPresence = {
    focusedPane: true,
    pane: null,
    shown: true,
    tabId: null,
};

export const TabPresenceContext = React.createContext<TabPresence>(routedPagePresence);

export function useTabPresence(): TabPresence {
    return React.use(TabPresenceContext);
}

export const TabIdContext = React.createContext<string | null>(null);

export function useTabId(): string | null {
    return React.use(TabIdContext);
}

import * as React from 'react';
import type { BrowserCommand, BrowserTab } from '../../lib/desktop-browser.ts';
import type { BrowserFind } from './use-browser-find.ts';
import type { BrowserHistoryEntry } from './use-browser-history.ts';

export interface BrowserViews {
    command: (input: BrowserCommand) => void;
    find: BrowserFind;
    history: BrowserHistoryEntry[];
    ready: boolean;
    views: ReadonlyMap<string, BrowserTab>;
}

export const BrowserViewsContext = React.createContext<BrowserViews | null>(null);

export function useBrowserViews(): BrowserViews | null {
    return React.use(BrowserViewsContext);
}

export function useBrowserView(viewId: string): BrowserTab | null {
    return React.use(BrowserViewsContext)?.views.get(viewId) ?? null;
}

export function browserAddressId(viewId: string): string {
    return `browser-address-${viewId}`;
}

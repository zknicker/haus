import * as React from 'react';
import type { PaneSide } from './panes-model.ts';

export interface PanePresence {
    focusedPane: boolean;
    shown: boolean;
}

export const routedPagePresence: PanePresence = { focusedPane: true, shown: true };

export const PanePresenceContext = React.createContext<PanePresence>(routedPagePresence);

export function usePanePresence() {
    return React.use(PanePresenceContext);
}

export const PaneContext = React.createContext<PaneSide | null>(null);

export function usePane() {
    return React.use(PaneContext);
}

export const PaneFrameContext = React.createContext('');

export function usePaneFrameId() {
    return React.use(PaneFrameContext);
}

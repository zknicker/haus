import { type BrowserOpenRequest, newBrowserViewId } from '../../lib/desktop-browser.ts';
import {
    type DesktopPanesState,
    type PageHistory,
    type PageLocation,
    paneLocation,
    type PaneSide,
} from '../desktop-panes/panes-model.ts';
import type { HeldBrowserViews } from './held-browser-views.ts';

export type BrowserPageLocation = Extract<PageLocation, { kind: 'browser' }>;

export function browserOpenGesture(request: BrowserOpenRequest) {
    return (request.background ? 'right' : 'auto') satisfies 'auto' | 'right';
}

export function newBrowserLocation(url: string, viewId: string = newBrowserViewId()) {
    return {
        kind: 'browser',
        title: new URL(url).hostname,
        url,
        viewId,
    } satisfies BrowserPageLocation;
}

export function paneShowingView(state: DesktopPanesState, viewId: string) {
    return paneSides.find((pane) => paneViewId(state, pane) === viewId) ?? null;
}

export function paneOfView(state: DesktopPanesState, held: HeldBrowserViews, viewId: string) {
    const frameId = held.get(viewId);
    return frameId === undefined
        ? paneShowingView(state, viewId)
        : (paneSides.find((pane) => state[pane]?.frameId === frameId) ?? null);
}

export function keptViewIds(state: DesktopPanesState) {
    return new Set(paneSides.flatMap((pane) => nearestViewIds(state[pane])));
}

function nearestViewIds(history: PageHistory | null) {
    const visits = (history?.entries ?? []).flatMap(({ location }, index) =>
        location.kind === 'browser'
            ? [{ distance: Math.abs(index - (history?.index ?? 0)), viewId: location.viewId }]
            : []
    );
    return visits
        .sort((a, b) => a.distance - b.distance)
        .slice(0, viewsKeptPerPane)
        .map(({ viewId }) => viewId);
}

export function focusedViewId(state: DesktopPanesState) {
    return paneViewId(state, state.focusedPane);
}

function paneViewId(state: DesktopPanesState, pane: PaneSide) {
    const location = paneLocation(state, pane);
    return location?.kind === 'browser' ? location.viewId : null;
}

const paneSides: readonly PaneSide[] = ['primary', 'secondary'];
const viewsKeptPerPane = 5;

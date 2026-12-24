import type { BrowserTab } from '../../lib/desktop-browser.ts';
import type { DesktopPaneCommands } from '../desktop-panes/desktop-panes-context.ts';
import { currentEntry } from '../desktop-panes/page-history.ts';
import type { PageHistory, PaneSide } from '../desktop-panes/panes-model.ts';
import type { BrowserViews } from './browser-views-context.ts';

export type HistoryDirection = 'back' | 'forward';

export type PageHistoryStep = { kind: 'view' } | { delta: -1 | 1; kind: 'pane' } | null;

export function pageHistoryStep(input: {
    direction: HistoryDirection;
    history: PageHistory;
    view: Pick<BrowserTab, 'canGoBack' | 'canGoForward'> | null;
}) {
    const { direction, history, view } = input;
    const back = direction === 'back';
    if (view && (back ? view.canGoBack : view.canGoForward)) {
        return { kind: 'view' } satisfies PageHistoryStep;
    }
    const delta = back ? -1 : 1;
    const index = history.index + delta;
    return (
        index >= 0 && index < history.entries.length ? { delta, kind: 'pane' } : null
    ) satisfies PageHistoryStep;
}

export function stepPageHistory(input: {
    direction: HistoryDirection;
    pane: PaneSide;
    panes: Pick<DesktopPaneCommands, 'go' | 'store'>;
    views: BrowserViews | null;
}) {
    const { direction, pane, panes, views } = input;
    const history = panes.store.latest()[pane];
    if (!history) {
        return;
    }
    const { location } = currentEntry(history);
    const view = location.kind === 'browser' ? (views?.views.get(location.viewId) ?? null) : null;
    const step = pageHistoryStep({ direction, history, view });
    if (step?.kind === 'view' && view) {
        views?.command({ kind: 'navigate', action: direction, id: view.id });
    } else if (step?.kind === 'pane') {
        panes.go(pane, step.delta);
    }
}

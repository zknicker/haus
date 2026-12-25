import type { BrowserTab } from '../../lib/desktop-browser.ts';
import { useBrowserViews } from '../browser/browser-views-context.ts';
import {
    type HistoryDirection,
    pageHistoryStep,
    stepPageHistory,
} from '../browser/page-history-step.ts';
import {
    type HistorySteps,
    historyStepsFromKey,
    historyStepsKey,
    noHistorySteps,
} from '../shell/history-steps.ts';
import { useDesktopPaneCommands, useDesktopPanesSelector } from './desktop-panes-context.ts';
import { currentEntry } from './page-history.ts';
import type { DesktopPanesState } from './panes-model.ts';

export function useFocusedPaneHistory() {
    const panes = useDesktopPaneCommands();
    const views = useBrowserViews();
    const key = useDesktopPanesSelector((state) =>
        historyStepsKey(paneHistorySteps(state, views?.views ?? null))
    );
    const steps = historyStepsFromKey(key);
    const step = (direction: HistoryDirection) =>
        stepPageHistory({
            direction,
            pane: panes.store.snapshot().focusedPane,
            panes,
            views,
        });
    return {
        back: () => step('back'),
        canGoBack: steps.back,
        canGoForward: steps.forward,
        forward: () => step('forward'),
    };
}

export function paneHistorySteps(
    state: DesktopPanesState,
    views: ReadonlyMap<string, Pick<BrowserTab, 'canGoBack' | 'canGoForward'>> | null
) {
    const history = state[state.focusedPane];
    if (!history) {
        return noHistorySteps;
    }
    const { location } = currentEntry(history);
    const view = location.kind === 'browser' ? (views?.get(location.viewId) ?? null) : null;
    const can = (direction: HistoryDirection) =>
        pageHistoryStep({ direction, history, view }) !== null;
    return { back: can('back'), forward: can('forward') } satisfies HistorySteps;
}

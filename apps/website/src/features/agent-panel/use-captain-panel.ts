import { useWindowSplit } from '../../hooks/desktop-panes/use-window-split.ts';
import { useViewportBelow } from '../../hooks/use-viewport-below.ts';
import { type AgentPanelView, captainPanelState } from './agent-panel-model.ts';
import {
    setAgentPanelOpen,
    showAgentPanel,
    useStoredAgentPanelState,
} from './agent-panel-store.ts';
import { setLiveOpen, setBrowserOpen } from './live/live-state.ts';
import { panelTakesOverBelow } from './panel-widths.ts';

export function useCaptainPanel(panelKey: string) {
    const { open, view } = captainPanelState(useStoredAgentPanelState(panelKey), {
        coversChat: useViewportBelow(panelTakesOverBelow),
        split: useWindowSplit(),
    });
    return {
        open,
        showView: (next: AgentPanelView) => showAgentPanel(panelKey, next),
        toggle: () => {
            setBrowserOpen(panelKey, false);
            setLiveOpen(panelKey, false);
            setAgentPanelOpen(panelKey, !open);
        },
        view,
    };
}

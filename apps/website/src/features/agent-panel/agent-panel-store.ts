import {
    type AgentPanelState,
    type AgentPanelView,
    agentPanelStateSchema,
    overviewView,
} from './agent-panel-model.ts';
import { createPanelStore } from './panel-store.ts';

const panels = createPanelStore<AgentPanelState>('haus.agentPanel.v2', agentPanelStateSchema);

export function useStoredAgentPanelState(key: string) {
    return panels.useState(key);
}

export function setAgentPanelOpen(key: string, open: boolean) {
    panels.write(key, { open, view: panels.read(key)?.view ?? overviewView });
}

export function showAgentPanel(key: string, view: AgentPanelView) {
    panels.write(key, { open: true, view });
}

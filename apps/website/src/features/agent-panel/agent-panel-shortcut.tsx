import * as React from 'react';
import { usePanePresence } from '../../hooks/desktop-panes/pane-presence.ts';
import { useViewShown } from '../../hooks/desktop-panes/view-shown.ts';
import { isAgentPanelKey } from './agent-panel-key.ts';

export function AgentPanelShortcut({ onToggle }: { onToggle: () => void }) {
    const presence = usePanePresence();
    const viewShown = useViewShown();
    const active = presence.shown && presence.focusedPane;
    const onKeyDown = React.useEffectEvent((event: KeyboardEvent) => {
        if (!(isAgentPanelKey(event) && viewShown.isShown())) {
            return;
        }
        event.preventDefault();
        if (!event.repeat) {
            onToggle();
        }
    });
    React.useEffect(() => {
        if (!active) {
            return;
        }
        window.addEventListener('keydown', onKeyDown);
        return () => window.removeEventListener('keydown', onKeyDown);
    }, [active]);
    return null;
}
